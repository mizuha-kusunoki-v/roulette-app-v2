import { useCallback, useEffect, useState } from "react";
import { AUTH_REQUIRED_EVENT, getAdminToken, setAdminToken } from "../api/adminToken";
import { fetchAdminAuthStatus } from "../api/client";

/**
 * 管理トークンの入力欄。サーバーで ADMIN_TOKEN を設定しているときだけ表示する。
 * トークンはこのブラウザに保存されるので、入力は最初の1回だけでよい。
 */
export const AdminTokenPanel = () => {
  const [required, setRequired] = useState(false);
  const [valid, setValid] = useState(true);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      const status = await fetchAdminAuthStatus();
      setRequired(status.required);
      setValid(status.valid);
      return status;
    } catch {
      return null; // サーバーに届かないときは、再接続後にまた確かめる
    }
  }, []);

  useEffect(() => {
    check();
    // 書き込みが 401 で拒否されたら、確かめ直して入力欄を出す
    const onAuthRequired = () => {
      check();
    };
    window.addEventListener(AUTH_REQUIRED_EVENT, onAuthRequired);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, onAuthRequired);
  }, [check]);

  const save = async () => {
    const previous = getAdminToken();
    setAdminToken(input.trim());
    const status = await check();
    if (status && !status.valid) {
      setAdminToken(previous);
      setMessage("トークンが違います。");
      return;
    }
    setInput("");
    setMessage(status ? "保存しました。" : "サーバーに接続できません。接続後にもう一度お試しください。");
  };

  const forget = () => {
    setAdminToken("");
    setMessage(null);
    check();
  };

  if (!required) return null;

  return (
    <div style={{ border: "1px solid #ccc", padding: "8px", margin: "8px 0" }}>
      <h2>管理トークン</h2>
      {valid ? (
        <p>
          認証済みです。{" "}
          <button onClick={forget}>このブラウザから削除</button>
        </p>
      ) : (
        <>
          <p style={{ color: "#c00" }}>
            抽選や設定の変更には、管理トークンが必要です (サーバーの .env の ADMIN_TOKEN)。
          </p>
          <input
            type="password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && input.trim()) save();
            }}
            placeholder="管理トークン"
            autoComplete="off"
          />
          <button onClick={save} disabled={!input.trim()}>
            保存
          </button>
        </>
      )}
      {message && <p>{message}</p>}
    </div>
  );
};
