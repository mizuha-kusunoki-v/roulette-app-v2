import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from frontend import mount_frontend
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
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
)

# 開発サーバー (npm start、ポート3000) から API を呼ぶためのもの。
# ビルド済みフロントを同じポートで配信するときは同一オリジンなので不要。
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(roulette_router)
app.include_router(restriction_router)

# API のルートより後に登録する (API のパスを優先させるため)
mount_frontend(app)
