// 書き込み系 API の管理トークン (サーバーで ADMIN_TOKEN を設定したときだけ必要)。
// このブラウザの localStorage に保存し、書き込み系のリクエストに X-Admin-Token ヘッダーで付ける。

const STORAGE_KEY = "roulette.adminToken";
export const ADMIN_TOKEN_HEADER = "X-Admin-Token";
/** 書き込みが 401 で拒否されたときに window に送るイベント (管理画面がトークン欄を開く)。 */
export const AUTH_REQUIRED_EVENT = "roulette:admin-auth-required";

export function getAdminToken(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAdminToken(token: string) {
  try {
    if (token) localStorage.setItem(STORAGE_KEY, token);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage が使えない環境では保存しない
  }
}

export function adminTokenHeaders(): Record<string, string> {
  const token = getAdminToken();
  return token ? { [ADMIN_TOKEN_HEADER]: token } : {};
}
