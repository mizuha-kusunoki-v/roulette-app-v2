# syntax=docker/dockerfile:1
#
# 配信用ルーレットアプリ (常駐用)
# 1つのコンテナで、FastAPI が API・WebSocket・ビルド済みフロントを同じポートで配信する。

# ── 1. フロントのビルド ──────────────────────────────────────────────────────
# package-lock.json は npm 11 (Node 24) で作っている。npm 10 だと npm ci が食い違いエラーになる
FROM node:24-bookworm-slim AS frontend
WORKDIR /src
COPY vtuber-roulette/package.json vtuber-roulette/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vtuber-roulette/ ./
RUN npm run build

# ── 2. 実行環境 ──────────────────────────────────────────────────────────────
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    FRONTEND_DIR=/app/frontend \
    STATE_FILE=/data/state.json \
    ENABLE_DOCS=0

WORKDIR /app
COPY vtuber-roulette-api/requirements.txt ./
RUN pip install -r requirements.txt

COPY vtuber-roulette-api/ ./
COPY --from=frontend /src/build ./frontend

# 状態ファイルの置き場所。compose では ./data をここにマウントする
RUN mkdir -p /data && chown 1000:1000 /data

# 非rootで実行 (compose の user: で上書きできる)
USER 1000:1000

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/state', timeout=3)"]

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
