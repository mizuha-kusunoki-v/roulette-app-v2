"""書き込み系 API の簡易保護 (R8)。

環境変数 ADMIN_TOKEN を設定すると、POST / PUT / PATCH / DELETE に
ヘッダー `X-Admin-Token: <トークン>` が必要になる。空なら無効 (今までどおり)。

認証なしのまま使えるもの:
  - GET (状態の取得 /state、WebSocket /ws、画面・静的ファイル、/docs)
  - ビューワー (OBS) が送る演出完了の通知 (/presentation_complete)
    ※ 進められるのは、いま演出中の round_id の phase だけ
"""

import hmac
import logging
import os

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("uvicorn.error")

TOKEN_HEADER = "X-Admin-Token"
_PROTECTED_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
_EXEMPT_PATHS = {"/presentation_complete", "/restriction/presentation_complete"}


def _configured_token() -> str:
    return os.environ.get("ADMIN_TOKEN", "").strip()


def _token_ok(provided: str | None, expected: str) -> bool:
    if not provided:
        return False
    return hmac.compare_digest(provided.strip().encode("utf-8"), expected.encode("utf-8"))


def log_auth_mode() -> None:
    if _configured_token():
        logger.info("write APIs require %s (ADMIN_TOKEN is set)", TOKEN_HEADER)
    else:
        logger.info("write APIs are not protected (ADMIN_TOKEN is empty)")


async def require_admin_token(request: Request, call_next):
    expected = _configured_token()
    if (
        expected
        and request.method in _PROTECTED_METHODS
        and request.url.path not in _EXEMPT_PATHS
        and not _token_ok(request.headers.get(TOKEN_HEADER), expected)
    ):
        return JSONResponse(
            status_code=401,
            content={"detail": "管理トークンが正しくありません。管理画面の「管理トークン」に入力してください。"},
        )
    return await call_next(request)


router = APIRouter()


@router.get("/admin_auth", include_in_schema=False)
def admin_auth_status(request: Request):
    """管理画面向け: トークンが必要か、送ったトークンが正しいかを返す。"""
    expected = _configured_token()
    if not expected:
        return {"required": False, "valid": True}
    return {"required": True, "valid": _token_ok(request.headers.get(TOKEN_HEADER), expected)}
