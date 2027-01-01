import React, { useRef, useState, useEffect } from "react";
import { Copy, Users, LogOut, Play, UserPlus } from "lucide-react";
import { BlindPicker, blindLabel } from "./BlindPicker.jsx";
import { levels } from "./game";
import "./room.css";
const roomCode = () => new URLSearchParams(location.search).get("room");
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
    if (roomCode())
      window.history.replaceState(null, "", location.pathname);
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
          version: room.version,
          purchaseSeq: cmd === "rebuy" ? room.purchaseSeq : undefined,
          hand: room.game?.id,
          step: room.game?.logs.length,
        }),
      );
  }
  return { room, enter, leave, error, busy, send, setError };
}
export function Join({ live, profile }) {
  const [locked, setLocked] = useState(false);
  const [bigBlind, setBigBlind] = useState(20);
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState(roomCode() ? "join" : "create"),
    [code, setCode] = useState(roomCode() || ""),
    [name, setName] = useState(profile.name);
  return (
    <div className="room-ui">
      <div className="room-tabs">
        {["create", "join"].map((s, i) => (
          <button
            key={s}
            onClick={() => {
              setMode(s);
              setPassword("");
              setLocked(false);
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
          <BlindPicker value={bigBlind} onChange={setBigBlind} disabled={live.busy} />
          <b>是否设置房间密码？</b>
          <div className="room-tabs">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                aria-pressed={value === locked}
                className={value === locked ? "selected" : ""}
                onClick={() => {
                  setLocked(value);
                  setPassword("");
                  live.setError("");
                }}
              >
                {value ? "设置密码" : "不设密码"}
              </button>
            ))}
          </div>
          {locked && (
            <label>
              房间密码
              <input
                type="password"
                autoComplete="new-password"
                placeholder="输入房间密码，另行告诉朋友"
                maxLength={32}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <p>最多 6 人。创建后可复制房间链接。</p>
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
          <label>
            房间密码
            <input
              type="password"
              autoComplete="off"
              placeholder="无密码房间可留空"
              maxLength={32}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                live.setError("");
              }}
            />
          </label>
          <p>正在进行的牌局会在下一手为你安排座位。</p>
        </>
      )}
      {live.error && <p role="alert">{live.error}</p>}
      <button
        className="primary"
        disabled={
          live.busy ||
          (locked && !password.trim()) ||
          !name.trim() ||
          (mode === "join" && !code.trim())
        }
        onClick={() =>
          live.enter({
            cmd: mode,
            ...(mode === "create" ? { bigBlind } : {}),
            password,
            profile: { name: name.trim(), avatar: profile.avatar },
            code: code.trim().split("room=").pop().toLowerCase(),
          })
        }
      >
        <Users />
        {live.busy ? "连接中…" : mode === "join" ? "加入房间" : "确认"}
      </button>
    </div>
  );
}
function canDeal({ host, playing, members, level }) {
  return (
    host &&
    !playing &&
    members.every((m) => m.balance > 0) &&
    (members.length >= 2 || level != null)
  );
}

const points = (n) => n.toLocaleString("en-US");
function Net({ value }) {
  return (
    <strong
      className={value > 0 ? "net-win" : value < 0 ? "net-loss" : "net-even"}
    >
      {value > 0 ? "+" : ""}
      {points(value)}
    </strong>
  );
}
export function SessionTotal({ room, open }) {
  return (
    <button className="session-total" onClick={open} title="查看我的积分">
      本局盈亏 <Net value={room.sessionNet} />
    </button>
  );
}
function BuyPoints({ live, close }) {
  const { room, send, error, setError } = live;
  const [choice, choose] = useState(1000);
  const [custom, setCustom] = useState("");
  const [order, setOrder] = useState(null);
  const pending = order && room.purchaseSeq === order.seq && !error;
  const complete = order && room.purchaseSeq > order.seq;
  const amount = choice === "custom" ? Number(custom) : choice;
  const valid =
    (choice !== "custom" || /^\d+$/.test(custom)) &&
    Number.isSafeInteger(amount) &&
    amount > 0;
  function select(value) {
    if (pending) return;
    choose(value);
    setOrder(null);
    setError("");
  }
  function buy(e) {
    e.preventDefault();
    if (!valid || room.playing || pending || complete) return;
    setError("");
    setOrder({ seq: room.purchaseSeq, amount });
    send("rebuy", amount);
  }
  return (
    <form className="buy-points" onSubmit={buy}>
      <div className="buy-title">
        <b>购买积分</b>
        <small>模拟购买，无需付款</small>
      </div>
      <div className="buy-options">
        {[1000, 3000, 5000, "custom"].map((option) => (
          <button
            type="button"
            key={option}
            disabled={!!pending || room.playing}
            aria-pressed={choice === option}
            onClick={() => select(option)}
          >
            {option === "custom" ? "自定义" : points(option)}
          </button>
        ))}
      </div>
      {choice === "custom" && (
        <input
          autoFocus
          inputMode="numeric"
          aria-label="自定义积分"
          placeholder="请输入正整数"
          disabled={!!pending || room.playing}
          value={custom}
          onChange={(e) => {
            setCustom(e.target.value);
            select("custom");
          }}
        />
      )}
      {room.playing ? (
        <p>本手进行中，结算后可以购买。</p>
      ) : complete ? (
        <div className="purchase-success" role="status">
          已到账 {points(order.amount)} 积分
          <button type="button" onClick={close}>
            完成
          </button>
        </div>
      ) : (
        <>
          {error ? (
            <p role="alert">{error}</p>
          ) : !valid && custom !== "" ? (
            <p role="alert">请输入有效的正整数积分。</p>
          ) : null}
          <button className="primary" disabled={!valid || !!pending}>
            {pending
              ? "购买中…"
              : valid
                ? "确认购买 " + points(amount) + " 积分"
                : "确认购买"}
          </button>
        </>
      )}
    </form>
  );
}
export function PointDetails({ live, close }) {
  const { room } = live;
  const mine = room.members.find((m) => m.me);
  const added = mine.balance - 2000 - room.sessionNet;
  return (
    <div className="point-details">
      <div>
        入房积分<b>2,000</b>
      </div>
      <div>
        累计购买<b>{points(added)}</b>
      </div>
      <div>
        结算余额<b>{points(mine.balance)}</b>
      </div>
      <div>
        本局盈亏
        <Net value={room.sessionNet} />
      </div>
      <p>购买积分不计入盈亏，离房后重新统计。</p>
      <BuyPoints live={live} close={close} />
    </div>
  );
}
export function HandResult({ live, invite, openPoints }) {
  const { room, send, leave } = live;
  const { members, game, host } = room;
  const mine = members.find((m) => m.me);
  const waiting = members.some((m) => m.balance === 0);
  return (
    <>
      <div className="hand-summary" aria-live="polite">
        <div>
          本手盈亏
          <Net value={game.net} />
        </div>
        <div>
          本局盈亏
          <Net value={room.sessionNet} />
        </div>
        <div>
          剩余积分<strong>{points(mine.balance)}</strong>
        </div>
      </div>
      {mine.balance === 0 ? (
        <div className="rebuy">
          <button className="primary" onClick={openPoints}>
            购买积分
          </button>
          <div>
            模拟购买，无需付款<button onClick={leave}>离开房间</button>
          </div>
        </div>
      ) : waiting ? (
        <span className="deal-status">等待玩家补充积分</span>
      ) : canDeal(room) ? (
        <button className="primary" onClick={() => send("start")}>
          下一手 <Play />
        </button>
      ) : host ? (
        <button className="primary" onClick={invite}>
          <UserPlus />
          邀请好友
        </button>
      ) : (
        <span className="deal-status">等待房主发牌</span>
      )}
    </>
  );
}

export function WaitingTable({ live, Avatar, invite, openPoints, preview }) {
  const { room, send, leave } = live;
  const members = room?.members ?? [{ ...preview, me: true }];
  const me = members.findIndex((m) => m.me);
  return (
    <main className="focus waiting-table" inert={!room}>
      <section className="game">
        <div className="toolbar">
          <b>
            <em /> 好友桌
          </b>
          <span className="blind">
            <Users /> {members.length} / 6
          </span>
          {room && (
            <>
              <SessionTotal room={room} open={openPoints} />
              <div className="spacer" />
              <button className="invite" onClick={invite} title="邀请好友">
                <UserPlus /> 邀请好友
              </button>
              <button onClick={leave} aria-label="离开房间">
                <LogOut /> <span>离开房间</span>
              </button>
            </>
          )}
        </div>
        <div className="arena">
          <img
            src="/dealer.png"
            className="dealer"
            alt="荷官"
            draggable="false"
          />
          <div className="felt">
            {room && (
              <div className="center" aria-live="polite">
                <span className="waiting-blinds">盲注 {blindLabel(room.bigBlind)}</span>
                {canDeal(room) ? (
                  <button className="primary" onClick={() => send("start")}>
                    <Play /> 开始发牌
                  </button>
                ) : (
                  <b>
                    {room.playing
                      ? "等待下一手入座"
                      : room.host
                        ? "等待好友加入"
                        : "等待房主发牌"}
                  </b>
                )}
              </div>
            )}
          </div>
          {Array.from({ length: 6 }, (_, i) => {
            // Match the seat rotation used after the host deals.
            const member = members[(me + i) % 6];
            const seat = "seat s" + i;
            if (!member)
              return (
                <button key={i} className={seat} onClick={invite}>
                  <UserPlus /> 空座
                </button>
              );
            return (
              <div key={i} className={seat}>
                <button className="plate" onClick={invite}>
                  <Avatar i={member.avatar} />
                  <div>
                    <b>
                      <strong title={member.name}>{member.name}</strong>
                    </b>
                    {room && <span>{points(member.balance)} 积分</span>}
                    <div className="seat-role">
                      {!room
                        ? "你"
                        : (member === members[0] ? "房主" : "真人") +
                          (member.me ? " · 你" : "")}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

export function Lobby({ live, Avatar, close }) {
  const { room, send, leave } = live;
  const [copied, setCopied] = useState(false);
  const { members, link, host, game, playing, level } = room;
  const canStart = canDeal(room);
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
      <p>小盲 / 大盲　{blindLabel(room.bigBlind)}</p>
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
        朋友登录后可用链接入房。新用户需先向管理员索取注册邀请码。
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
          {m.balance === 0 ? "待补充 " : m.waiting ? "下手入座 " : ""}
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
            : members.some((m) => m.balance === 0)
              ? "等待玩家补充积分或离开房间。"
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
