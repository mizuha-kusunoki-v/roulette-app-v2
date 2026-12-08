"""ビルド済みフロント (vtuber-roulette/build) を FastAPI から配信する。

API・WebSocket と同じポートで配信することで、URL が同一オリジンになる。
ビルド成果物が見つからないとき (start.bat による開発時など) は何もしない。
"""

import logging
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

logger = logging.getLogger(__name__)

_DEFAULT_DIR = Path(__file__).resolve().parent.parent / "vtuber-roulette" / "build"

# index.html は更新がすぐ反映されるよう、キャッシュさせない
# (static/ 以下のファイル名にはハッシュが付くので、キャッシュしてよい)
_NO_CACHE = {"Cache-Control": "no-cache"}


def frontend_dir() -> Path:
    return Path(os.environ.get("FRONTEND_DIR", str(_DEFAULT_DIR))).resolve()


def mount_frontend(app: FastAPI) -> bool:
    """フロントの配信ルートを登録する。API のルーターより後に呼ぶこと。"""
    root = frontend_dir()
    index = root / "index.html"
    if not index.is_file():
        logger.info("frontend build not found at %s; serving API only", root)
        return False

    static_dir = root / "static"
    if static_dir.is_dir():
        app.mount("/static", StaticFiles(directory=static_dir), name="static")

    def serve_index() -> FileResponse:
        return FileResponse(index, headers=_NO_CACHE)

    # React Router (BrowserRouter) の画面。どれも index.html を返し、画面はフロント側で切り替える
    @app.get("/", include_in_schema=False)
    def spa_root():
        return serve_index()

    @app.get("/viewer", include_in_schema=False)
    def spa_viewer():
        return serve_index()

    @app.get("/viewer/{rest:path}", include_in_schema=False)
    def spa_viewer_sub(rest: str):
        return serve_index()

    # build 直下のファイル (favicon.ico, manifest.json など)。
    # API のルートが先に登録されているので、/state などとは競合しない。
    @app.get("/{filename}", include_in_schema=False)
    def root_file(filename: str):
        path = (root / filename).resolve()
        if path.parent != root or not path.is_file() or path.name == "index.html":
            raise HTTPException(status_code=404, detail="Not Found")
        return FileResponse(path)

    logger.info("serving frontend from %s", root)
    return True
