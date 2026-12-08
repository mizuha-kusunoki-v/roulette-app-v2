"""常駐運用のための堅牢化: spinning の自動解除 (R4) と状態の永続化 (R5)。

抽選ロジック (roulette/logic.py) やルーター、API の入出力には手を入れず、
外側から状態を見張る形で実装している。

環境変数:
  SPIN_TIMEOUT_SEC  spinning がこの秒数続いたら result に進める (既定 15、0 で無効)
  PERSIST_STATE     状態をファイルに保存するか (既定 1、0 で無効)
  STATE_FILE        保存先 (既定 <このフォルダ>/data/state.json)
"""

import asyncio
import json
import logging
import os
import tempfile
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, Request

import restriction.router as restriction_router_module
from restriction.models import RestrictionState
from roulette.logic import state as roulette_state
from roulette.models import RouletteState

logger = logging.getLogger("uvicorn.error")

_DEFAULT_STATE_FILE = Path(__file__).resolve().parent / "data" / "state.json"
_TICK_SEC = 0.5
_FILE_VERSION = 1
_WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _env_flag(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


def _env_float(name: str, default: float) -> float:
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    try:
        return float(value)
    except ValueError:
        logger.warning("invalid %s=%r; using %s", name, value, default)
        return default


# ── R5: 状態の永続化 ─────────────────────────────────────────────────────────

class StateStore:
    """抽選と縛りルーレットの状態を1つの JSON ファイルに保存・復元する。"""

    def __init__(self, path: Path, enabled: bool):
        self.path = path
        self.enabled = enabled
        self._lock = threading.Lock()
        self._last_saved: str | None = None
        self._failing = False

    @staticmethod
    def _snapshot() -> str:
        # 縛りルーレットの状態はリセット時にオブジェクトごと差し替えられるので、
        # 毎回ルーターのモジュールから最新のものを取り出す
        data = {
            "version": _FILE_VERSION,
            "roulette": roulette_state.model_dump(mode="json"),
            "restriction": restriction_router_module.restriction_state.model_dump(mode="json"),
        }
        return json.dumps(data, ensure_ascii=False, indent=2)

    def load(self) -> None:
        if not self.enabled:
            logger.info("state persistence is disabled (PERSIST_STATE=0)")
            return
        if not self.path.exists():
            logger.info("no saved state at %s; starting with empty state", self.path)
            return

        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            roulette = RouletteState.model_validate(raw["roulette"])
            restriction = RestrictionState.model_validate(raw.get("restriction") or {})
        except Exception as exc:  # 壊れたファイルでも落とさない
            backup = self.path.with_name(
                f"{self.path.name}.corrupt-{datetime.now():%Y%m%d-%H%M%S}"
            )
            try:
                os.replace(self.path, backup)
                moved = f"moved to {backup}"
            except OSError:
                moved = "could not move it aside"
            logger.error(
                "failed to load saved state from %s (%s: %s); starting with empty state (%s)",
                self.path, type(exc).__name__, exc, moved,
            )
            return

        # 演出の途中で止まっていた場合、抽選自体は確定済みなので結果表示に進めておく
        if roulette.phase == "spinning":
            roulette.phase = "result"
        if restriction.phase == "spinning":
            restriction.phase = "result"

        # 抽選の状態は各モジュールが同じオブジェクトを参照しているので、中身を入れ替える
        for field in RouletteState.model_fields:
            setattr(roulette_state, field, getattr(roulette, field))
        restriction_router_module.restriction_state = restriction

        self._last_saved = self._snapshot()
        logger.info(
            "restored state from %s (participants=%d, history=%d)",
            self.path, len(roulette.participants), len(roulette.history),
        )

    def save_if_changed(self) -> None:
        if not self.enabled:
            return
        try:
            text = self._snapshot()
        except Exception:
            # 別スレッドで状態を書き換えている最中だった場合など。次の機会に保存する
            return

        with self._lock:
            if text == self._last_saved:
                return
            try:
                self._write_atomic(text)
            except OSError as exc:
                if not self._failing:
                    logger.error("failed to save state to %s: %s", self.path, exc)
                self._failing = True
                return
            if self._failing:
                logger.info("saving state to %s works again", self.path)
            self._failing = False
            self._last_saved = text

    def _write_atomic(self, text: str) -> None:
        """一時ファイルに書いてから rename する。途中で落ちても元のファイルは壊れない。"""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".state-", suffix=".tmp", dir=self.path.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(text)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.path)
        except BaseException:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise


# ── R4: spinning の自動解除 ──────────────────────────────────────────────────

class SpinTimeout:
    """spinning が一定時間続いたら result に進める (ビューワー不在でも管理画面が固まらないように)。

    ビューワーが通常どおり POST /presentation_complete を送った場合は、
    その時点で result になるので、ここでは何もしない。
    """

    def __init__(self, timeout_sec: float):
        self.timeout_sec = timeout_sec
        self._round_id: str | None = None
        self._since = 0.0

    def check(self) -> bool:
        if self.timeout_sec <= 0 or roulette_state.phase != "spinning":
            self._round_id = None
            return False

        now = time.monotonic()
        if roulette_state.round_id != self._round_id:
            # 新しい抽選の spinning を見つけた
            self._round_id = roulette_state.round_id
            self._since = now
            return False

        if now - self._since < self.timeout_sec:
            return False

        roulette_state.phase = "result"
        logger.info(
            "round %s stayed spinning for %.0fs without presentation_complete; moved to result",
            self._round_id, self.timeout_sec,
        )
        self._round_id = None
        return True


# ── FastAPI への組み込み ─────────────────────────────────────────────────────

_store: StateStore | None = None


async def _background_loop(store: StateStore, spin: SpinTimeout) -> None:
    while True:
        await asyncio.sleep(_TICK_SEC)
        try:
            spin.check()
            # 書き込み API 以外で起きた変化 (自動解除など) もここで保存する
            await asyncio.to_thread(store.save_if_changed)
        except Exception:
            logger.exception("resident background task failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _store
    store = StateStore(
        Path(os.environ.get("STATE_FILE", str(_DEFAULT_STATE_FILE))),
        _env_flag("PERSIST_STATE", True),
    )
    spin = SpinTimeout(_env_float("SPIN_TIMEOUT_SEC", 15.0))
    store.load()
    _store = store

    task = asyncio.create_task(_background_loop(store, spin))
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        store.save_if_changed()
        _store = None


async def save_after_write(request: Request, call_next):
    """書き込み系のリクエストのあと、レスポンスを返す前に状態を保存する。"""
    response = await call_next(request)
    if request.method in _WRITE_METHODS and _store is not None:
        await asyncio.to_thread(_store.save_if_changed)
    return response
