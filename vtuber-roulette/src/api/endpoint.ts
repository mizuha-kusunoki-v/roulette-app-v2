// API / WebSocket の接続先を決める共通ヘルパー。
//
// - 本番 (FastAPI がビルド済みフロントを配信) では、ページと同じオリジンに接続する。
//   例: http://<ミニPC>:8000/viewer/result → http://<ミニPC>:8000/state, ws://<ミニPC>:8000/ws
// - 開発サーバー (npm start、ポート3000) では、従来どおり 127.0.0.1:8000 の API に接続する。
//   start.bat によるローカル起動の動作を変えないため。

const DEV_SERVER_PORT = "3000";
const DEV_API_ORIGIN = "http://127.0.0.1:8000";

function isDevServer(): boolean {
  return window.location.port === DEV_SERVER_PORT;
}

/** HTTP API のベースURL (末尾スラッシュなし)。 */
export function apiBaseUrl(): string {
  if (isDevServer()) return DEV_API_ORIGIN;
  return window.location.origin;
}

/** WebSocket のURL。https のページでは wss を使う。 */
export function wsUrl(path: string = "/ws"): string {
  const base = new URL(apiBaseUrl());
  const protocol = base.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${base.host}${path}`;
}
