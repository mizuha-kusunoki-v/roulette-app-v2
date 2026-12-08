import { DrawMode, OrganizerMode, RouletteState } from "../types";
import { apiBaseUrl } from "./endpoint";

// 接続先は endpoint.ts で決める (本番は同一オリジン、開発サーバーでは 127.0.0.1:8000)

async function ensureOk(res: Response) {
  if (res.ok) return;

  let message = "リクエストに失敗しました。";
  try {
    const data = await res.json();
    message = data.detail ?? data.reason ?? message;
  } catch {
    message = res.statusText || message;
  }
  throw new Error(message);
}

export async function fetchState(): Promise<RouletteState> {
  const res = await fetch(`${apiBaseUrl()}/state`);
  await ensureOk(res);
  return res.json();
}

export async function updateParticipants(participants: string[]) {
  const res = await fetch(`${apiBaseUrl()}/participants`, {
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
  const res = await fetch(`${apiBaseUrl()}/organizer_config`, {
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
  const res = await fetch(`${apiBaseUrl()}/forced_players`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ forced_players: forcedPlayers, forced_player_teams: forcedPlayerTeams }),
  });
  await ensureOk(res);
}

export async function updateExcludedPlayers(excludedPlayers: string[]) {
  const res = await fetch(`${apiBaseUrl()}/excluded_players`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ excluded_players: excludedPlayers }),
  });
  await ensureOk(res);
}

export async function draw(mode: DrawMode) {
  const res = await fetch(`${apiBaseUrl()}/draw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  await ensureOk(res);

  const data = await res.json();
  return data.result;
}

export async function updateDrawSettings(missThreshold: number, enableAutoForce: boolean) {
  const res = await fetch(`${apiBaseUrl()}/draw_settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ miss_threshold: missThreshold, enable_auto_force: enableAutoForce }),
  });
  await ensureOk(res);
}

export async function notifyPresentationComplete(roundId: string) {
  const res = await fetch(`${apiBaseUrl()}/presentation_complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ round_id: roundId }),
  });
  await ensureOk(res);
}

export async function resetState() {
  const res = await fetch(`${apiBaseUrl()}/reset`, {
    method: "POST",
  });
  await ensureOk(res);
}


export async function deleteHistoryRecord(roundId: string) {
  const res = await fetch(`${apiBaseUrl()}/history/${encodeURIComponent(roundId)}`, {
    method: "DELETE",
  });
  await ensureOk(res);
}
