import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from admin_auth import log_auth_mode, require_admin_token
from admin_auth import router as admin_auth_router
from frontend import mount_frontend
from resident import lifespan, save_after_write
from roulette.router import router as roulette_router
from restriction.router import router as restriction_router


def _env_flag(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


# /docs (Swagger)・/redoc・/openapi.json を出すか。
# ローカル開発 (start.bat) では従来どおり出す。Docker では ENABLE_DOCS=0 で隠す。
_docs_enabled = _env_flag("ENABLE_DOCS", True)

app = FastAPI(
    # 起動時の状態の復元、spinning の自動解除、定期保存 (resident.py)
    lifespan=lifespan,
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
)

# ミドルウェアは、あとに登録したものほど外側で動く。
# 外側から: CORS → 管理トークンの確認 → 状態の保存 → 各 API

# 書き込み系の API のあと、状態を data/state.json に保存する
app.middleware("http")(save_after_write)

# ADMIN_TOKEN を設定したときだけ、書き込み系の API にトークンを求める
app.middleware("http")(require_admin_token)
log_auth_mode()

# 開発サーバー (npm start、ポート3000) から API を呼ぶためのもの。
# ビルド済みフロントを同じポートで配信するときは同一オリジンなので不要。
# 一番外側に置き、401 の応答にも CORS ヘッダーが付くようにする。
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin_auth_router)
app.include_router(roulette_router)
app.include_router(restriction_router)

# API のルートより後に登録する (API のパスを優先させるため)
mount_frontend(app)
