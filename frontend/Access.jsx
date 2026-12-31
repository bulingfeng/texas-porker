import React, { useEffect, useState } from "react";
import { Spade, ArrowRight } from "lucide-react";
import "./access.css";

async function request(path, data) {
  const response = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  return response.json();
}

export default function Access({ App }) {
  const [user, setUser] = useState(null);
  const [code, setCode] = useState("");
  const [registering, register] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const offline = "与训练室的连接已断开，请重新进入";
  function reset(message = "") {
    setUser(null);
    setError(message);
    setBusy(false);
  }
  async function guest() {
    setBusy(true);
    try {
      const info = await request("guest", {});
      if (!info.id) return reset(info.error || offline);
      setError("");
      setUser(info);
    } catch {
      reset(offline);
    }
  }
  useEffect(() => {
    request("me")
      .then((info) => {
        if (info.id) setUser(info);
        else if (new URLSearchParams(location.search).get("room")) guest();
        else reset();
      })
      .catch(() => reset(offline));
  }, []);
  useEffect(() => {
    if (!user) return;
    const stream = new EventSource("/api/events");
    stream.onmessage = (e) => {
      const info = JSON.parse(e.data);
      if (info.id !== user.id)
        reset(info.error || "登录状态已变更，请重新进入");
    };
    stream.onerror = () => reset(offline);
    return () => stream.close();
  }, [user]);
  async function enter(e) {
    e.preventDefault();
    if (!code.trim()) return reset("请输入邀请码");
    if (registering && !name.trim()) return reset("请输入昵称");
    setBusy(true);
    try {
      const info = await request(
        "enter",
        registering ? { code, name } : { code },
      );
      if (info.needsRegistration) {
        register(true);
        return reset();
      }
      if (info.error) return reset(info.error);
      register(false);
      setName("");
      setCode("");
      setError("");
      setUser(info);
    } catch {
      reset(offline);
    }
  }
  async function leave() {
    try {
      await request("leave", {});
      window.history.replaceState(null, "", location.pathname);
      reset();
    } catch {
      reset(offline);
    }
  }
  if (user) return <App key={user.id} user={user} leave={leave} />;
  return (
    <div className="gate">
      <form onSubmit={enter}>
        <div className="brand">
          <span>
            <Spade fill="currentColor" />
          </span>
          PocketLab
        </div>
        <h1>{registering ? "注册玩家" : "进入训练室"}</h1>
        <p>
          {registering
            ? "邀请码有效。设置昵称即可完成注册。"
            : "首次使用邀请码注册，之后凭原码登录。"}
        </p>
        {registering ? (
          <label key="name">
            玩家昵称
            <input
              autoFocus
              autoComplete="off"
              value={name}
              disabled={busy}
              maxLength={12}
              placeholder="输入昵称，最多 12 个字符"
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
            />
          </label>
        ) : (
          <label key="code">
            邀请码
            <input
              autoComplete="off"
              placeholder="输入邀请码"
              disabled={busy}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError("");
              }}
            />
          </label>
        )}
        {error && <div role="alert">{error}</div>}
        <button disabled={busy} className="primary">
          {busy ? "正在连接…" : registering ? "注册并进入牌桌" : "继续"}
          <ArrowRight />
        </button>
        {!registering && (
          <button type="button" className="guest-entry" disabled={busy} onClick={guest}>
            访客组局
          </button>
        )}
        {registering && (
          <button
            type="button"
            style={{ margin: "10px auto 0" }}
            disabled={busy}
            onClick={() => {
              register(false);
              setError("");
              setName("");
            }}
          >
            更换邀请码
          </button>
        )}
      </form>
    </div>
  );
}
