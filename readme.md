# VTuber ルーレットアプリ

配信用のチーム対戦メンバー抽選ツールです。  
React フロントエンド + FastAPI バックエンドの構成で動作します。

---

## 機能概要

### ルーレット抽選
| モード | 人数 | 内容 |
|---|---|---|
| `standard_3` | 1v2 | 主催1人 + 抽選1人 vs 抽選2人 |
| `standard_4` | 2v2 | 抽選2人 vs 抽選2人 |
| `hosts_vs_duo` | 2v2 | 主催2人 vs 抽選2人 |
| `hosts_split_pairs` | 2v2 | 主催2人がそれぞれ抽選1人とペア |

### 抽選制御
- **手動強制抽選**：特定の参加者を必ず選出（チームA/B固定も可能）
- **自動強制抽選**：参加回数が中央値から大きく下回るプレイヤーを優先選出
- **ミスカウント**：N回連続で外れたプレイヤーを強制抽選（閾値設定可）
- **除外設定**：特定プレイヤーを一時的に抽選対象から外す
- **重複ペア抑制**：同じ対戦組み合わせが出た回数に応じて確率的に再抽選（最大10回）

### その他
- 抽選履歴の一覧表示・削除
- 縛りルーレット（対戦時の縛りをランダム抽選）
- スロット演出アニメーション（5秒）
- OBS 用ビュワーページ（`/viewer/result`）
- WebSocket によるリアルタイム状態同期

---

## フォルダ構成

```
roulette-app_new/
├── vtuber-roulette/         # フロントエンド (React)
│   └── src/
│       ├── AdminApp.tsx     # 管理画面
│       ├── App.tsx          # OBS ビュワー統合
│       ├── components/      # UI コンポーネント群
│       ├── api/client.ts    # バックエンド API クライアント
│       ├── api/endpoint.ts  # API / WebSocket の接続先の決定
│       ├── hooks/useStateSocket.ts  # WebSocket (自動再接続つき)
│       └── types.ts         # 型定義
│
├── vtuber-roulette-api/     # バックエンド (FastAPI)
│   ├── main.py              # アプリエントリーポイント
│   ├── frontend.py          # ビルド済みフロントの配信
│   ├── resident.py          # 状態の保存・復元、演出の自動解除
│   ├── admin_auth.py        # 書き込み系 API の管理トークン
│   ├── requirements.txt     # 依存パッケージ (バージョン固定)
│   ├── draw_config.py       # 自動強制抽選のパラメータ設定
│   ├── roulette/            # 抽選ルーレットモジュール
│   │   ├── logic.py         # 抽選ロジック
│   │   ├── models.py        # データモデル
│   │   └── router.py        # API ルーター
│   └── restriction/         # 縛りルーレットモジュール
│
├── Dockerfile               # 常駐用イメージ (フロントのビルド + FastAPI)
├── compose.yaml             # 常駐用の Docker Compose 設定
├── .env.example             # compose の設定例 (.env にコピーして使う)
└── start.bat                # ワンクリック起動スクリプト (Windows)
```

---

## セットアップ

### 必要なもの
- Python 3.11+
- Node.js 18+

### バックエンド

```bash
cd vtuber-roulette-api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### フロントエンド

```bash
cd vtuber-roulette
npm install
```

---

## 起動方法

### Windows（推奨）

ルートの `start.bat` をダブルクリック、または：

```bat
start.bat
```

バックエンド（port 8000）とフロントエンド（port 3000）が同時に起動します。

### 手動起動

**バックエンド：**
```bash
cd vtuber-roulette-api
.venv\Scripts\uvicorn.exe main:app --host 127.0.0.1 --port 8000 --reload
```

**フロントエンド：**
```bash
cd vtuber-roulette
npm start
```

---

## アクセス先

| URL | 用途 |
|---|---|
| `http://localhost:3000/` | 管理画面（配信者操作用） |
| `http://localhost:3000/viewer/result` | OBS ブラウザソース用ビュワー |
| `http://localhost:8000/docs` | API ドキュメント (Swagger UI) |

`npm run build` でフロントをビルドしておくと、`http://localhost:8000/` だけでも管理画面とビュワーが開けます (常駐運用と同じ構成)。

状態 (参加者・履歴など) は `vtuber-roulette-api/data/state.json` に保存され、サーバーを再起動しても残ります。まっさらから始めるときは、管理画面の「リセット」を使ってください。

---

## 常駐運用 (ミニPC + Docker)

自宅のミニPC (Ubuntu 24.04、Docker Engine + Compose) に常駐させ、配信用PCの OBS やブラウザから **LAN 経由で** 使う構成です。
1つのコンテナで、API・WebSocket・ビルド済みフロントを、同じポート (`8000`) で配信します。

> **LAN 内だけで使う前提です。ルーターのポート開放はしないでください。**
> 管理トークン (下記) は LAN 内向けの簡易な保護です。通信は暗号化されないので、インターネットに公開してはいけません。

### 初回セットアップ (ミニPC)

```bash
git clone https://github.com/mizuha-kusunoki-v/roulette-app-v2.git
cd roulette-app-v2
cp .env.example .env      # 必要に応じて編集
mkdir -p data             # 先に作る (無いと root 所有で作られ、コンテナから書き込めない)
docker compose up -d --build
```

動作確認:

```bash
docker compose ps         # STATUS が healthy になれば OK
docker compose logs -f    # ログ (Ctrl+C で抜ける)
```

ミニPCのユーザーの UID/GID が 1000 でない場合は、`id -u` / `id -g` の値を `.env` の `APP_UID` / `APP_GID` に書いてください。

### アクセス先

| URL | 用途 |
|---|---|
| `http://<ミニPCのLANアドレス>:8000/` | 管理画面 |
| `http://<ミニPCのLANアドレス>:8000/viewer/result` | OBS ブラウザソース用ビュワー |

ミニPCのアドレスが変わらないよう、ルーターの **DHCP 予約 (固定割り当て)** を設定しておくことをおすすめします。

### OBS の設定

- ブラウザソースの URL に `http://<ミニPCのLANアドレス>:8000/viewer/result` を指定します。
- 接続が切れても自動で再接続します (最大5秒間隔)。切れている間も、直前の表示 (「抽選結果待機中」や結果) のまま保ちます。
- 「表示されていないときにソースをシャットダウン」「シーンがアクティブになったときにブラウザの表示を更新」を使って読み込み直されても、サーバーの最新の状態から表示し直します。
- ビュワーを開いていなくても、抽選後 15 秒で演出中のロックが自動で解除されます (`SPIN_TIMEOUT_SEC`)。

### 更新

```bash
cd roulette-app-v2
git pull
docker compose up -d --build
```

状態は `./data` に残るので、更新しても参加者や履歴は消えません。

### バックアップと復元

状態は `./data/state.json` の1ファイルです (常に一時ファイル → 置き換えで書き込むので、動作中にコピーしても壊れません)。

```bash
cp data/state.json "backup-state-$(date +%Y%m%d-%H%M%S).json"
```

復元するときは、止めてから置き換えます。

```bash
docker compose stop
cp backup-state-XXXXXXXX-XXXXXX.json data/state.json
docker compose start
```

`state.json` が壊れていた場合は、`state.json.corrupt-<日時>` に退避したうえで、空の状態で起動します (ログに出ます)。

### ミニPCが落ちたときの退避 (配信用PCでローカル起動)

1. 配信用PCで、従来どおり `start.bat` を実行する。
2. OBS のブラウザソースの URL を `http://localhost:3000/viewer/result` に切り替える。管理画面は `http://localhost:3000/`。
3. 直前の状態を引き継ぎたいときは、ミニPCの `data/state.json` (またはバックアップ) を、配信用PCの `vtuber-roulette-api/data/state.json` にコピーしてから `start.bat` を実行する。

ミニPCが復旧したら、OBS の URL をミニPCに戻します。

### 設定 (`.env`)

| 変数 | 既定 | 内容 |
|---|---|---|
| `PORT` | `8000` | 公開するポート |
| `BIND_ADDR` | `0.0.0.0` | 待ち受けるアドレス。ミニPCのLANアドレスにすると、そのネットワークからだけ受け付ける |
| `APP_UID` / `APP_GID` | `1000` | コンテナを動かすユーザー (`./data` の所有者に合わせる) |
| `SPIN_TIMEOUT_SEC` | `15` | 演出中 (`spinning`) がこの秒数続いたら結果表示に進める。`0` で無効 |
| `PERSIST_STATE` | `1` | 状態を `./data/state.json` に保存する。`0` で無効 |
| `ENABLE_DOCS` | `0` | `/docs` (Swagger UI) を出す |
| `ADMIN_TOKEN` | (空) | 管理トークン。設定すると、書き込み系の API に必要になる (下記)。空なら保護しない |

ローカル起動 (`start.bat`・手動起動) でも、同じ環境変数 (`SPIN_TIMEOUT_SEC`・`PERSIST_STATE`・`ENABLE_DOCS`・`ADMIN_TOKEN`) と、`STATE_FILE` (保存先)・`FRONTEND_DIR` (ビルド済みフロントの場所) が使えます。ローカルでは `/docs` は既定で表示されます。

### 管理トークン (書き込み系 API の保護)

家のネットワークに他の人の端末がつながる可能性があるときは、`.env` に `ADMIN_TOKEN` を設定してください。

```bash
openssl rand -hex 16      # 出てきた文字列を .env の ADMIN_TOKEN= に書く
docker compose up -d      # 設定を反映
```

- 抽選・設定変更・リセット・履歴削除など (POST / DELETE) に、トークンが必要になります。
- 管理画面を開くと「管理トークン」欄が出るので、1回入力すればそのブラウザに保存されます。
- 次のものは、トークンなしのまま使えます: 状態の取得 (`GET /state`)、WebSocket (`/ws`)、画面、**OBS のビュワー** (演出完了の通知 `POST /presentation_complete` を含む)。
- トークンは `.env` にだけ書き、コミットしないでください。

### セキュリティについて

- コンテナは非 root ユーザー・読み取り専用ファイルシステム・全ケーパビリティ削除・`no-new-privileges` で動かしています。
- **Docker が公開したポートには、ufw などの OS のファイアウォール設定が効かないことがあります。** 待ち受けを絞りたいときは、`BIND_ADDR` を使ってください。
- `.env` と `data/` はコミットしないでください (`.gitignore` 済み)。

---

## 抽選パラメータ調整

`vtuber-roulette-api/draw_config.py` で自動強制抽選の挙動を調整できます。

```python
# 参加回数が中央値より AUTO_FORCE_MEDIAN_GAP 以上少ないと自動強制対象
AUTO_FORCE_MEDIAN_GAP = 2

# 1回の抽選で自動強制する最大人数（0 = 無制限）
AUTO_FORCE_MAX_PER_DRAW = 2
```

---

## API 概要

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/state` | 現在の状態を取得 |
| POST | `/participants` | 参加者リストを更新 |
| POST | `/organizer_config` | 主催設定を更新 |
| POST | `/forced_players` | 手動強制プレイヤーを設定 |
| POST | `/excluded_players` | 除外プレイヤーを設定 |
| POST | `/draw_settings` | 抽選設定（ミス閾値等）を変更 |
| POST | `/draw` | 抽選を実行 |
| POST | `/presentation_complete` | スロット演出完了を通知 |
| DELETE | `/history/{round_id}` | 指定した抽選履歴を削除 |
| POST | `/reset` | 全状態をリセット |
| WS | `/ws` | WebSocket リアルタイム同期 |
