import { useEffect, useRef, useState } from "react";
import { wsUrl } from "../api/endpoint";
import { RouletteState } from "../types";

// 再接続の待ち時間: 0.5秒から倍々で、上限5秒。
const RECONNECT_BASE_MS = 500;
const RECONNECT_MAX_MS = 5000;
// サーバーは状態を定期的に送ってくる。この時間なにも届かなければ、
// 接続が黙って切れた (ネットワーク越しで起きる半開き状態) とみなして張り直す。
const STALE_TIMEOUT_MS = 10000;

type Options = {
  /** 状態を受け取るたびに呼ばれる。 */
  onState: (state: RouletteState) => void;
  /** 切断後に再接続できたときに呼ばれる (初回接続では呼ばれない)。 */
  onReconnect?: () => void;
};

/**
 * `/ws` に接続し、切れたら指数バックオフで自動的に再接続する。
 * 戻り値は接続中かどうか。切断中も、最後に受け取った状態はそのまま残る。
 */
export function useStateSocket({ onState, onReconnect }: Options): boolean {
  const [connected, setConnected] = useState(false);

  // 最新のコールバックを参照する (再接続ループを作り直さないため)
  const onStateRef = useRef(onState);
  const onReconnectRef = useRef(onReconnect);
  onStateRef.current = onState;
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    let disposed = false;
    let ws: WebSocket | null = null;
    let attempt = 0;
    let everConnected = false;
    let reconnectTimer: number | null = null;
    let staleTimer: number | null = null;

    const clearStaleTimer = () => {
      if (staleTimer !== null) {
        window.clearTimeout(staleTimer);
        staleTimer = null;
      }
    };

    const armStaleTimer = (socket: WebSocket) => {
      clearStaleTimer();
      staleTimer = window.setTimeout(() => socket.close(), STALE_TIMEOUT_MS);
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== null) return;
      const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);
      attempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const connect = () => {
      if (disposed) return;
      const socket = new WebSocket(wsUrl("/ws"));
      ws = socket;

      socket.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setConnected(true);
        armStaleTimer(socket);
        if (everConnected) onReconnectRef.current?.();
        everConnected = true;
      };

      socket.onmessage = (e) => {
        if (disposed) return;
        armStaleTimer(socket);
        try {
          onStateRef.current(JSON.parse(e.data) as RouletteState);
        } catch {
          // 壊れたメッセージは無視する
        }
      };

      socket.onerror = () => {
        // 続けて onclose が呼ばれるので、そちらで再接続する
      };

      socket.onclose = () => {
        if (ws === socket) ws = null;
        clearStaleTimer();
        if (disposed) return;
        setConnected(false);
        scheduleReconnect();
      };
    };

    connect();

    return () => {
      disposed = true;
      clearStaleTimer();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return connected;
}
