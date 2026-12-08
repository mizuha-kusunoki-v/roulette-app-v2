import { useEffect, useRef, useState } from "react";
import { notifyPresentationComplete } from "../api/client";
import { useStateSocket } from "../hooks/useStateSocket";
import { RouletteState } from "../types";
import { getDisplayTeams } from "../utils/resultDisplay";
import "./roulette.css";

const ANIMATION_DURATION_MS = 5000;

export const ResultViewerPage = () => {
  const [serverState, setServerState] = useState<RouletteState | null>(null);
  const [displayName, setDisplayName] = useState<string>("");
  const [animating, setAnimating] = useState(false);

  const lastRoundIdRef = useRef<string | null>(null);
  const completedRoundIdRef = useRef<string | null>(null);
  const intervalRef = useRef<number | null>(null);

  // 切断中は最後に受け取った状態をそのまま表示し続ける (OBS にエラー表示を出さない)。
  // 再接続するとサーバーが最新の状態を送ってくるので、それで表示が追いつく。
  useStateSocket({ onState: setServerState });

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (!serverState?.round_id || !serverState.result) return;
    if (serverState.phase !== "spinning") return;
    if (serverState.round_id === lastRoundIdRef.current) return;

    lastRoundIdRef.current = serverState.round_id;
    const roundId = serverState.round_id;
    const candidates = [...serverState.participants];

    if (intervalRef.current !== null) clearInterval(intervalRef.current);

    setAnimating(true);
    const startTime = Date.now();

    intervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed >= ANIMATION_DURATION_MS) {
        clearInterval(intervalRef.current!);
        intervalRef.current = null;
        setAnimating(false);
        if (completedRoundIdRef.current !== roundId) {
          completedRoundIdRef.current = roundId;
          // 通知に失敗しても画面は変えない (サーバー側の自動解除で result に進む)
          notifyPresentationComplete(roundId).catch(() => {});
        }
        return;
      }
      setDisplayName(candidates[Math.floor(Math.random() * candidates.length)]);
    }, 80);
  }, [serverState]);

  if (!serverState) return <p>Loading...</p>;

  if (animating) {
    return (
      <div className="viewer-screen viewer-center">
        <div className="status-panel">抽選中...</div>
        <div className="slot-display">{displayName}</div>
      </div>
    );
  }

  if (serverState.phase === "spinning") {
    return (
      <div className="viewer-screen viewer-center">
        <div className="status-panel">抽選中</div>
      </div>
    );
  }

  if (!serverState.result) {
    return (
      <div className="viewer-screen viewer-center">
        <div className="status-panel">抽選結果待機中</div>
      </div>
    );
  }

  const teams = getDisplayTeams(
    serverState.result,
    serverState.organizers,
    serverState.organizer_mode,
    serverState.selected_organizer_indices,
  );

  return (
    <div className="viewer-screen viewer-center">
      <div className="result-panel">
        <h1 className="result-title">抽選結果</h1>
        {teams.map((team, index) => (
          <p
            key={team.label}
            className={`result-team ${index === 0 ? "team-a" : "team-b"}`}
          >
            {team.label}: {team.players.join(" / ")}
          </p>
        ))}
      </div>
    </div>
  );
};
