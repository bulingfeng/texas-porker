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
  const [registering, setRegistering] = useState(false);
  const [user, setUser] = useState(null);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const offline = "与训练室的连接已断开，请重新进入";
  function reset(message = "") {
    setUser(null);
    setError(message);
    setBusy(false);
  }
  useEffect(() => {
    // Credentials in the fragment stay out of HTTP requests. Prefill only.
    const link = new URLSearchParams(location.hash.slice(1));
    if (link.has("password") || link.has("name")) {
      history.replaceState(null, "", location.pathname + location.search);
      const account = link.get("name") || "";
      const secret = link.get("password") || "";
      if (!/^[A-Za-z]{1,12}$/.test(account) || !/^\d{6}$/.test(secret))
        return reset("登录链接不完整，请手动输入账号和密码");
      setName(account);
      setPassword(secret);
      reset();
      return;
    }
    request("me")
      .then((info) => {
        if (info.id && !info.guest) setUser(info);
        else if (new URLSearchParams(location.search).get("room"))
          return request("guest", {}).then((g) =>
            g.id ? setUser(g) : reset(offline),
          );
        else reset();
      })
      .catch(() => reset(offline));
  }, []);
  useEffect(() => {
    if (!user || user.guest) return;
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
    if (!name.trim() || !password.trim()) return reset("请输入账号和密码");
    if (registering && !/^[A-Za-z]{1,12}$/.test(name))
      return reset("用户名只能包含 1 至 12 个英文字母");
    setBusy(true);
    try {
      const info = await request(registering ? "register" : "login", {
        name: name.trim(),
        password,
      });
      if (!info.id) return reset(info.error || "登录失败，请重试");
      setRegistering(false);
      setPassword("");
      setError("");
      setUser(info);
    } catch {
      reset(offline);
    }
  }
  async function leave() {
    history.replaceState(null, "", location.pathname);

    try {
      await request("leave", {});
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
        <h1>{registering ? "注册账号" : "登录组局"}</h1>
        <p>
          {registering
            ? "用户名为 1–12 个英文字母，区分大小写。"
            : "登录后可以和机器人练习，或与亲友组局。"}
        </p>
        <label>
          {registering ? "用户名" : "账号"}
          <input
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            autoComplete="username"
            placeholder={registering ? "例如 Alice" : "输入账号"}
            maxLength={12}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
        </label>
        <label>
          密码
          <input
            type="password"
            disabled={busy}
            autoComplete={registering ? "new-password" : "current-password"}
            placeholder={registering ? "设置登录密码" : "输入登录密码"}
            maxLength={64}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "正在连接…" : registering ? "注册并登录" : "登录"}
          <ArrowRight />
        </button>
        <div className="auth-switch">
          {registering ? "已有账号？" : "还没有账号？"}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setRegistering(!registering);
              setPassword("");
              setError("");
            }}
          >
            {registering ? "返回登录" : "立即注册"}
          </button>
        </div>
      </form>
    </div>
  );
}
