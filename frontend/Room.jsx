import React, { useRef, useState, useEffect } from "react";
import { Copy, Users, LogOut, Play, UserPlus } from "lucide-react";
import { levels } from "./game";
import "./room.css";
export const invite = new URLSearchParams(location.search).get("room");
export function useRoom(onEnter, onExit) {
  const socket = useRef(null);
  const [room, setRoom] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  function leave() {
    const ws = socket.current;
    socket.current = null;
    ws?.close();
    setRoom(null);
    setError("");
    setBusy(false);
    onExit();
    if (invite) window.history.replaceState(null, "", location.pathname);
  }
  function enter(request) {
    if (socket.current) return;
    setBusy(true);
    setError("");
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(protocol + "//" + location.host + "/table");
    socket.current = ws;
    let entered = false;
    ws.onopen = () => {
      ws.send(JSON.stringify(request));
      ws.onopen = null;
    };
    ws.onmessage = (event) => {
      if (socket.current !== ws) return;
      const data = JSON.parse(event.data);
      setBusy(false);
      if (data.error) {
        setError(data.error);
        if (!entered) {
          socket.current = null;
          ws.close();
        }
        return;
      }
      if (!entered) onEnter();
      entered = true;
      setError("");
      setRoom(data);
    };
    ws.onclose = () => {
      if (socket.current !== ws) return;
      leave();
      setError("房间连接已断开，请检查网络并重新加入。");
    };
  }
  useEffect(() => () => socket.current?.close(), []);
  function send(cmd, amount) {
    if (socket.current?.readyState === 1)
      socket.current.send(
        JSON.stringify({
          cmd,
          amount,
          hand: room.game?.id,
          step: room.game?.logs.length,
        }),
      );
  }
  return { room, enter, leave, error, busy, send, setError };
}
export function Join({ live, profile }) {
  const roomCode = new URLSearchParams(location.search).get("room");
  const [mode, setMode] = useState(roomCode ? "join" : "create"),
    [level, setLevel] = useState(null),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(roomCode || ""),
    [name, setName] = useState(profile.name);
  return (
    <div className="room-ui">
      <div className="room-tabs">
        {["create", "join"].map((s, i) => (
          <button
            key={s}
            onClick={() => {
              if (s !== mode) setPassword("");
              setMode(s);
              live.setError("");
            }}
            className={mode === s ? "selected" : ""}
          >
            {i ? "加入房间" : "创建房间"}
          </button>
        ))}
      </div>
      <label>
        本桌昵称
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={12}
        />
      </label>
      {mode === "create" ? (
        <>
          <b>空座安排</b>
          <div className="room-tabs">
            {["只坐真人", ...levels.map((s) => s + " AI")].map((s, i) => (
              <button
                key={s}
                className={(level ?? -1) === i - 1 ? "selected" : ""}
                onClick={() => setLevel(i ? i - 1 : null)}
              >
                {s}
              </button>
            ))}
          </div>
          <p>
            最多 6
            人，共用同一局域网。开桌后生成邀请链接。第二位真人加入时自动取消暂停。
          </p>
        </>
      ) : (
        <>
          <label>
            房间码或邀请链接
            <input
              placeholder="粘贴房间码或邀请链接"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <p>牌局进行中会自动接手可行动的 AI 手牌和筹码，无可用座位时下一手入座。</p>
        </>
      )}
      <label>
        房间密码
        <input
          aria-label="房间密码"
          type="password"
          autoComplete="off"
          maxLength={64}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "create" ? "留空则不设密码" : "无密码房间可留空"}
        />
      </label>
      {live.error && <p role="alert">{live.error}</p>}
      <button
        className="primary"
        disabled={
          live.busy || !name.trim() || (mode === "join" && !code.trim())
        }
        onClick={() =>
          live.enter({
            cmd: mode,
            password,
            level,
            profile: { name: name.trim(), avatar: profile.avatar },
            code: code.trim().split("room=").pop().toLowerCase(),
          })
        }
      >
        <Users />
        {live.busy ? "连接中…" : mode === "join" ? "加入房间" : "创建并邀请"}
      </button>
    </div>
  );
}
export function Lobby({ live, Avatar, close }) {
  const { room, send, leave } = live;
  const [copied, setCopied] = useState(false);
  const { members, link, host, game, playing, level } = room;
  const canStart = host && !playing && (members.length >= 2 || level != null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      const el = document.querySelector(".room-link input");
      el.select();
      setCopied(document.execCommand("copy"));
    }
  }
  return (
    <div className="room-ui">
      <b>房间码 · {room.code}</b>
      <div className="room-link">
        <input
          aria-label="邀请链接"
          readOnly
          value={link}
          onClick={(e) => e.target.select()}
        />
        <button onClick={copy}>
          <Copy />
          {copied ? "已复制" : "复制链接"}
        </button>
      </div>
      <p>
        邀请同一局域网的朋友打开链接。
        {level == null
          ? "仅真人入座。"
          : "空座由" + levels[level] + " AI 补位。"}
      </p>
      <h3>在线真人 · {members.length} / 6</h3>
      {members.map((m, i) => (
        <div className="option" key={m.name}>
          <Avatar i={m.avatar} />
          <b>{m.name}</b>
          {m.me ? "（你）" : ""}
          <div className="spacer" />
          {m.waiting ? "下手入座 " : ""}
          {!i ? "房主" : "在线"}
        </div>
      ))}
      <p>
        {members.length > 1 ? "多人在线，暂停已关闭。" : "等待朋友加入。"}
        离桌后，本手由 AI 托管，下一手释放座位。
      </p>
      {canStart ? (
        <button
          className="primary"
          onClick={() => {
            send("start");
            close();
          }}
        >
          <Play />
          {game ? "下一手" : "开始发牌"}
        </button>
      ) : game && playing ? (
        <button className="primary" onClick={close}>
          返回牌桌
        </button>
      ) : (
        <p>
          {playing
            ? "牌局进行中，请等待下一手。"
            : host
              ? "至少需要 2 位真人才能发牌。"
              : "等待房主发牌。"}
        </p>
      )}
      <button className="leave" onClick={leave}>
        <LogOut />
        离开房间
      </button>
    </div>
  );
}
