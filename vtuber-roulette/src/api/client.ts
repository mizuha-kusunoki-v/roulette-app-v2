import { DrawMode, OrganizerMode, RouletteState } from "../types";
import { adminTokenHeaders, AUTH_REQUIRED_EVENT } from "./adminToken";
import { apiBaseUrl } from "./endpoint";

// 接続先は endpoint.ts で決める (本番は同一オリジン、開発サーバーでは 127.0.0.1:8000)。
// 管理トークンが保存されていれば、すべてのリクエストに付ける (サーバー側で不要なら無視される)。
function apiFetch(path: string, init: RequestInit = {}) {
  return fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers: { ...adminTokenHeaders(), ...(init.headers as Record<string, string> | undefined) },
  });
}

async function ensureOk(res: Response) {
  if (res.ok) return;

  if (res.status === 401) {
    window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
  }

  let message = "リクエストに失敗しました。";
  try {
    const data = await res.json();
    message = data.detail ?? data.reason ?? message;
  } catch {
    message = res.statusText || message;
  }
  throw new Error(message);
}

export type AdminAuthStatus = { required: boolean; valid: boolean };

/** 管理トークンが必要か、いま保存しているトークンが正しいかを確かめる。 */
export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await apiFetch(`/admin_auth`);
  if (res.status === 404) return { required: false, valid: true }; // 古いサーバー
  await ensureOk(res);
  return res.json();
}

export async function fetchState(): Promise<RouletteState> {
  const res = await apiFetch(`/state`);
  await ensureOk(res);
  return res.json();
}

export async function updateParticipants(participants: string[]) {
  const res = await apiFetch(`/participants`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ participants }),
  });
  await ensureOk(res);
}

export async function updateOrganizerConfig(
  organizerMode: OrganizerMode,
  organizers: string[],
  selectedOrganizerIndices: number[],
) {
  const res = await apiFetch(`/organizer_config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      organizer_mode: organizerMode,
      organizers,
      selected_organizer_indices: selectedOrganizerIndices,
    }),
  });
  await ensureOk(res);
}

export async function updateForcedPlayers(
  forcedPlayers: string[],
  forcedPlayerTeams: Record<string, "none" | "A" | "B"> = {},
) {
  const res = await apiFetch(`/forced_players`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ forced_players: forcedPlayers, forced_player_teams: forcedPlayerTeams }),
  });
  await ensureOk(res);
}

export async function updateExcludedPlayers(excludedPlayers: string[]) {
  const res = await apiFetch(`/excluded_players`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ excluded_players: excludedPlayers }),
  });
  await ensureOk(res);
}

export async function draw(mode: DrawMode) {
  const res = await apiFetch(`/draw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  await ensureOk(res);

  const data = await res.json();
  return data.result;
}

export async function updateDrawSettings(missThreshold: number, enableAutoForce: boolean) {
  const res = await apiFetch(`/draw_settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ miss_threshold: missThreshold, enable_auto_force: enableAutoForce }),
  });
  await ensureOk(res);
}

export async function notifyPresentationComplete(roundId: string) {
  const res = await apiFetch(`/presentation_complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ round_id: roundId }),
  });
  await ensureOk(res);
}

export async function resetState() {
  const res = await apiFetch(`/reset`, {
    method: "POST",
  });
  await ensureOk(res);
}


export async function deleteHistoryRecord(roundId: string) {
  const res = await apiFetch(`/history/${encodeURIComponent(roundId)}`, {
    method: "DELETE",
  });
  await ensureOk(res);
}
