import React, { useState as state, useEffect as effect, useRef } from "react";
import Access from "./Access.jsx";
import { createRoot } from "react-dom/client";
import {
  Spade,
  Bot,
  Users,
  ChartNoAxesCombined,
  Settings2,
  Plus,
  Minus,
  ChevronDown,
  ChevronRight,
  Layers,
  ScrollText,
  Lightbulb,
  X,
  RotateCcw,
  Play,
  Pause,
  Pencil,
  GraduationCap,
  Check,
  Coins,
  ArrowRight,
  Expand,
  Shrink,
  UserPlus,
} from "lucide-react";
import {
  names,
  levels,
  rounds,
  labels,
  start,
  act,
  bot,
  type,
  pot,
  rank,
} from "./game";
import "./design/tokens.css";
import { version } from "./package.json";
import "./style.css";
import Players from "./Players";
import Analysis from "./Records";
import Course from "./Course";
import "./learn.css";
import Profile, { loadProfile } from "./Profile";
const displayResult = (s, profile) =>
  s?.replace(/我(?= \+)/g, () => profile.name);
const fmt = (n) => n.toLocaleString("en-US"),
  suit = { s: "♠", h: "♥", d: "♦", c: "♣" };
function Avatar({ i }) {
  if (typeof i === "string") return <img className="avatar" src={i} alt="" />;
  const color = [
      "#475879",
      "#f8d8ac",
      "#ed8546",
      "#f8f8fe",
      "#a3a3bb",
      "#bb8056",
    ][i],
    bg = ["#86afff", "#f5b875", "#9cdacc", "#b9c4fd", "#f2b8d2", "#ffce86"][i];
  return (
    <svg className="avatar" viewBox="0 0 64 64" style={{ background: bg }}>
      <ellipse cx="32" cy="64" rx="23" ry="14" fill={i ? color : "#243253"} />
      {!i ? (
        <>
          <path
            fill="#ffcfad"
            d="M12 29Q12 10 32 10T52 29V40Q48 54 32 56Q16 54 12 40Z"
          />
          <path
            fill="#202741"
            d="M10 35Q2 12 20 10Q24 3 44 6L52 3L49 10Q60 17 52 35L44 21Q35 28 17 25Z"
          />
          <path
            stroke="#202741"
            strokeWidth="3"
            fill="none"
            d="M12 32H52M15 32Q16 47 28 39L30 32M34 32L36 39Q48 47 49 32"
          />
          <path
            stroke="#963d36"
            strokeWidth="2"
            fill="none"
            d="M27 46Q32 50 37 46"
          />
        </>
      ) : (
        <>
          {[0, 1].map((k) => (
            <g key={k} transform={k ? "translate(64) scale(-1 1)" : ""}>
              {[1, 2, 4].includes(i) ? (
                <path
                  fill={color}
                  stroke="#453332"
                  strokeWidth="1.6"
                  d="M7 30L8 7Q9 4 25 19Z"
                />
              ) : (
                <circle
                  cx="13"
                  cy="18"
                  r="10"
                  fill={i === 3 ? "#202630" : "#754834"}
                />
              )}
            </g>
          ))}
          <ellipse
            cx="32"
            cy="36"
            rx="27"
            ry="23"
            fill={color}
            stroke="#413236"
            strokeWidth="1.5"
          />
          <path
            fill="#fff7e9"
            d={
              i === 2
                ? "M6 33Q23 31 32 47Q42 31 58 33Q55 57 32 58Q10 57 6 33"
                : "M17 47C17 33 47 33 47 47S17 61 17 47"
            }
          />
          {[20, 44].map((x) => (
            <g key={x}>
              {i === 3 && (
                <ellipse cx={x} cy="34" rx="9" ry="10" fill="#202532" />
              )}
              <circle cx={x} cy="34" r="3.8" fill="#241f27" />
              <circle cx={x - 1} cy="33" r="1.4" fill="white" />
            </g>
          ))}
          <path fill="#28212b" d="M27 41Q32 38 37 41Q32 50 27 41" />
          <path
            fill="none"
            stroke="#352834"
            strokeWidth="1.6"
            d="M25 47Q29 51 32 45Q35 51 39 47"
          />
          {i === 4 && (
            <path
              stroke="#545064"
              strokeWidth="3"
              d="M25 15l2 7m5-8v9m7-8-2 7"
            />
          )}
        </>
      )}
    </svg>
  );
}
function Card({ c }) {
  return (
    <span
      className={
        "card " +
        (!c
          ? "empty"
          : c === "back"
            ? "back"
            : "hd".includes(c[1])
              ? "red"
              : "")
      }
    >
      {c && c !== "back" && (
        <>
          <b>
            {c[0] === "T" ? "10" : c[0]}
            <small>{suit[c[1]]}</small>
          </b>
          <strong>{suit[c[1]]}</strong>
        </>
      )}
    </span>
  );
}
function Cards({ cards }) {
  return cards.map((c, i) => <Card c={c} key={i} />);
}
function Log({ g, profile }) {
  let ref = useRef();
  effect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [g]);
  return (
    <div className="log" ref={ref}>
      {g.logs.map(({ r, cards, i, a, b, aiName }, k) =>
        r != null ? (
          <div className="stage" key={k}>
            {rounds[r]}{" "}
            {cards?.map((c) => (
              <span key={c} className={"hd".includes(c[1]) ? "red" : ""}>
                {c[0]}
                {suit[c[1]]}
              </span>
            ))}
            {g.online ? a : displayResult(a, profile)}
          </div>
        ) : (
          <div key={k} className={"row " + (!i && !aiName ? "mine" : "")}>
            <Avatar i={g.online ? g.p[i].avatar : i || profile.avatar} />
            <b>{g.online ? aiName || g.p[i].name : i ? names[i] : profile.name}</b>
            <span className={a === "弃牌" ? "muted" : ""}>{a}</span>
            <strong>{b ? fmt(b) : ""}</strong>
          </div>
        ),
      )}
    </div>
  );
}
function advice(g) {
  let p = g.p[0],
    t = type([...p.cards, ...g.board]),
    cost = Math.min(p.money, g.high - p.bet);
  if (g.result)
    return g.stats.chase
      ? "你曾用高牌跟注超过半池的下注。复盘时检查听牌的补牌数和底池赔率。"
      : p.out
        ? "回看弃牌前的下注量，想一想对手有哪些可能的价值牌。"
        : "回看每一轮行动，想想哪些更弱的牌会跟注你的下注。";
  if (p.out) return "你已弃牌。观察对手的下注尺度，看看摊牌时他们拿了什么牌。";
  if (g.turn !== 0)
    return "留意对手的位置与下注量。轮到你时，这里会展示当前牌型和底池赔率。";
  let desc =
    g.street === 1 &&
    p.cards.some((c) => rank(c) === Math.max(...g.board.map(rank))) &&
    t === 1
      ? "你击中了顶对，" +
        (p.cards.some((c) => rank(c) === 14) ? "A 踢脚。" : "")
      : "当前牌型为" + labels[t] + "。";
  return (
    desc +
    (cost
      ? "跟注需要约 " +
        Math.ceil((100 * cost) / (pot(g) + cost)) +
        "% 的胜率。" +
        (t
          ? "可以考虑跟注，观察下一步行动。"
          : "先判断有多少张牌能帮你改善牌力。")
      : "可以免费过牌，也可以下注争取价值。")
  );
}
import {
  Join,
  Lobby,
  WaitingTable,
  useRoom,
  PointDetails,
  SessionTotal,
  HandResult,
} from "./Room";
function ModePicker({ onSelect, leave }) {
  const [checking, setChecking] = state(false);
  const [error, setError] = state("");
  const request = useRef(null);
  effect(() => () => request.current?.abort(), []);
  function choose(mode) {
    request.current?.abort();
    onSelect(mode);
  }
  async function train() {
    if (checking) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setChecking(true);
    try {
      const response = await fetch("/api/model-status", {
        cache: "no-store",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(10000),
        ]),
      });
      if (!response.ok) throw Error();
      const { configured } = await response.json();
      if (controller.signal.aborted) return;
      if (typeof configured !== "boolean") throw Error();
      if (configured) onSelect("");
      else setError("请先在管理后台的「模型设置」中配置模型 API。");
    } catch {
      if (!controller.signal.aborted)
        setError("暂时无法检查模型配置，请检查网络后重试。");
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }
  return (
    <div className="gate">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="mode-title"
        className="mode-picker"
      >
        <div className="brand">
          <span>
            <Spade fill="currentColor" />
          </span>
          PocketLab
        </div>
        <h1 id="mode-title">选择玩法</h1>
        <button className="mode-option" disabled={checking} onClick={train}>
          <span>
            <Bot />
          </span>
          <div>
            和机器人玩
            <small>
              {checking ? "正在检查模型配置…" : "进入训练桌，随时练习"}
            </small>
          </div>
          <ChevronRight />
        </button>
        {error && <div role="alert">{error}</div>}
        <button
          className="mode-option friends"
          onClick={() => choose("好友房间")}
        >
          <span>
            <Users />
          </span>
          <div>
            真人玩<small>创建或加入房间，和亲友一起玩</small>
          </div>
          <ChevronRight />
        </button>
        <button className="mode-option course-entry" onClick={() => choose("新手课程")}>
          <span><GraduationCap /></span>
          <div>新手学打牌<small>认清大小盲，试打一手，学会算积分</small></div>
          <ChevronRight />
        </button>
        <button
          className="switch-account"
          onClick={() => {
            request.current?.abort();
            leave();
          }}
        >
          退出登录
        </button>
      </section>
    </div>
  );
}

function App({ user, leave }) {
  const handsKey = "pocketHands:" + user.id;
  const [profile, setProfile] = state(() => loadProfile(user));
  const editProfile = () => M(user.guest ? "房间成员" : "编辑个人资料");
  let [history, H] = state(() => JSON.parse(localStorage[handsKey] || "[]")),
    [config, C] = state([1, 1, 1, 1, 1]),
    [localGame, G] = state(() =>
      start((history[0]?.id || 0) + 1, config, true),
    ),
    [page, P] = state(0),
    [modal, M] = state(() =>
      new URLSearchParams(location.search).get("room")
        ? "好友房间"
        : "选择玩法",
    ),
    [draft, D] = state(config),
    [localPaused, U] = state(false),
    [amount, A] = state(null),
    [focus, F] = state(false),
    [review, R] = state(null);
  const live = useRoom(
    () => {
      M("");
      P(0);
      A(null);
    },
    () => {
      M(user.guest ? "" : "选择玩法");
      P(0);
      A(null);
    },
    user.guest,
  );
  const { room, send } = live;
  const closeModal = () => {
    if (modal === "好友房间" && !room) {
      if (location.search)
        window.history.replaceState(null, "", location.pathname);
      live.setError("");
      M("选择玩法");
    } else M("");
  };
  const g = room?.game || localGame;
  const paused = room ? room.paused : localPaused;
  const lobby = room && modal === "房间成员";
  const previewRoom = !room && modal === "好友房间";
  const togglePause = () => (room ? send("pause") : U(!paused));
  const saved = useRef("");
  effect(() => {
    if (user.guest) return;
    if (!room?.game) {
      saved.current = "";
      return;
    }
    const key = room.code + ":" + g.id;
    if (!g.result || saved.current === key) return;
    saved.current = key;
    const prior = JSON.parse(localStorage[handsKey] || "[]");
    const h = [
      {
        ...g,
        id: Math.max(localGame.id, prior[0]?.id || 0) + 1,
        endedAt: Date.now(),
        time: new Date().toLocaleString("zh-CN"),
      },
      ...prior,
    ];
    localStorage[handsKey] = JSON.stringify(h);
    H(h);
  }, [room]);
  effect(() => {
    A(null);
  }, [g.id, g.logs.length]);
  let p = g.p[0],
    max = p.bet + p.money,
    min = Math.min(max, g.high + g.min),
    input = amount ?? String(min),
    locked = max <= g.high || p.done,
    warning = !/^\d+$/.test(input)
      ? "请输入整数"
      : +input < min
        ? "最少 " + fmt(min)
        : +input > max
          ? "最多 " + fmt(max)
          : "",
    clamp = (n) => Math.max(min, Math.min(max, n)),
    raise = clamp(Number(input) || min),
    setRaise = (n) => A(String(clamp(n))),
    my = g.turn === 0,
    cost = Math.min(p.money, g.high - p.bet),
    done = !!g.result;
  function move(a) {
    if (room) return send("move", a);
    commit(act(g, a));
  }
  function commit(n) {
    G(n);
    A(null);
    if (n.result) {
      const current = JSON.parse(localStorage[handsKey] || "[]");
      let h = [
        {
          ...n,
          id: Math.max(n.id, (current[0]?.id || 0) + 1),
          endedAt: Date.now(),
          time: new Date().toLocaleString("zh-CN"),
        },
        ...current,
      ];
      localStorage[handsKey] = JSON.stringify(h);
      H(h);
    }
  }
  effect(() => {
    if (!user.guest && !room && !done && !my && !modal && !page && !paused) {
      let timer = setTimeout(() => move(bot(g)), p.out ? 270 : 850);
      return () => clearTimeout(timer);
    }
  }, [g, modal, page, paused, room]);
  function reset(seats = config) {
    G(start(Math.max(g.id, history[0]?.id || 0) + 1, seats));
    C(seats);
    A(null);
    U(false);
    M("");
  }
  function settings(i) {
    if (room) return M("房间成员");
    D(config);
    M(typeof i === "number" ? names[i] + " · 座位设置" : "牌桌设置");
  }
  function show(h) {
    R(h);
    M("第 " + h.id + " 手 · 复盘");
  }
  const played = history.filter((h) => !h.demo);
  const metric = (k) =>
    played.length
      ? Math.round(
          (100 * played.filter((h) => h.stats[k]).length) / played.length,
        ) + "%"
      : "—";
  if (modal === "选择玩法" && !room)
    return <ModePicker onSelect={M} leave={leave} />;
  if (modal === "新手课程" && !room && !user.guest)
    return <article><Course key={user.id} user={user} Cards={Cards} standalone play={() => M("选择玩法")} /></article>;
  if (user.guest && !room) {
    return (
      <div className="gate">
        <section className="dialog guest-room">
          <h3>
            好友房间
            <div className="spacer" />
            <button onClick={leave}>返回登录</button>
          </h3>
          <Join live={live} profile={profile} guest={user.guest} />
        </section>
      </div>
    );
  }
  return (
    <>
      <header inert={previewRoom}>
        <nav>
          <div className="brand">
            <span>
              <Spade fill="currentColor" size={23} />
            </span>
            PocketLab <small className="release">v{version}</small>
          </div>
          <div className="nav-pages">
            {(user.guest ? ["牌桌"] : ["牌桌", "数据分析", "课程教学"]).map(
              (s, i) => {
                let Icon = [Layers, ChartNoAxesCombined, GraduationCap][i];
                return (
                  <button
                    key={s}
                    aria-current={i === page ? "page" : undefined}
                    className={i === page ? "selected" : ""}
                    onClick={() => P(i)}
                  >
                    <Icon />
                    {s}
                  </button>
                );
              },
            )}
          </div>
          <div className="nav-tools">
            <button title="牌桌设置" onClick={() => settings()}>
              <Settings2 />
            </button>
            <button
              className="profile"
              onClick={editProfile}
              aria-label="编辑个人资料"
              title={profile.bio || "编辑个人资料"}
            >
              <Avatar i={profile.avatar} />
              <span>
                {user.guest
                  ? room.members.find((m) => m.me)?.name
                  : profile.name}
              </span>
              <ChevronDown />
            </button>
          </div>
        </nav>
      </header>
      {room && page !== 0 && room.game?.turn === 0 && (
        <button className="turn-alert" onClick={() => P(0)}>
          好友桌轮到你了 · 返回牌桌 <ArrowRight />
        </button>
      )}
      {live.error && !modal && (
        <div className="online-error" onClick={() => live.setError("")}>
          {live.error} ×
        </div>
      )}
      {previewRoom ? (
        <WaitingTable live={live} Avatar={Avatar} preview={profile} />
      ) : !page && room && !room.game ? (
        <WaitingTable
          openPoints={() => M("我的积分")}
          live={live}
          Avatar={Avatar}
          invite={() => M("房间成员")}
        />
      ) : !page ? (
        <main className={focus ? "focus" : ""}>
          <section className="game">
            <div className="toolbar">
              <b>
                <em /> {room ? "好友桌" : "AI 训练桌"}
              </b>
              <span className="blind">
                <Coins />
                盲注 10 / 20
              </span>
              <span>
                第 {g.id} 手{g.demo ? " · 示例" : ""}
              </span>
              {room && <SessionTotal room={room} open={() => M("我的积分")} />}
              <div className="spacer" />
              {room && (
                <button
                  title="邀请好友"
                  className="invite"
                  onClick={() => M("房间成员")}
                >
                  <UserPlus />
                  <span>邀请好友</span>
                </button>
              )}
              <Players
                game={g}
                room={room}
                profile={profile}
                Avatar={Avatar}
                settings={settings}
              />
              {(!room || room.members.length === 1) && (
                <button title={paused ? "继续" : "暂停"} onClick={togglePause}>
                  {paused ? <Play /> : <Pause />}
                </button>
              )}
              <button title="切换专注模式" onClick={() => F(!focus)}>
                {focus ? <Shrink /> : <Expand />}
              </button>
            </div>
            <div className="arena" key={g.id}>
              <img
                src="/dealer.png"
                className="dealer"
                alt="荷官"
                draggable="false"
              />
              <div className="felt">
                <div className="center">
                  <div className="pot">
                    <span className="chips">
                      <i />
                      <i />
                      <i />
                    </span>
                    底池 <b>{fmt(pot(g))}</b>
                  </div>
                  <div className="board">
                    <Cards
                      cards={Array.from({ length: 5 }, (_, i) => g.board[i])}
                    />
                  </div>
                  <div className="round">
                    {paused
                      ? "已暂停"
                      : done
                        ? room
                          ? g.result
                          : displayResult(g.result, profile)
                        : g.street
                          ? rounds[g.street] + "圈"
                          : "翻牌前"}
                  </div>
                </div>
              </div>
              {g.p.map((x, i) =>
                i && x.level == null ? (
                  <button
                    className={"seat s" + i}
                    key={i}
                    onClick={() => settings(i)}
                  >
                    {room ? <UserPlus /> : <Settings2 />} 空座
                  </button>
                ) : (
                  <div
                    key={i}
                    className={
                      "seat s" +
                      i +
                      (x.out ? " folded" : "") +
                      (g.turn === i ? " active" : "")
                    }
                  >
                    <div
                      className="hand"
                      onClick={!i ? () => M("我的手牌") : undefined}
                      style={{ "--order": (i - g.dealer + 5) % 6 }}
                    >
                      <Cards
                        cards={
                          !i || (g.show && !x.out) ? x.cards : ["back", "back"]
                        }
                      />
                    </div>
                    <button
                      className="plate"
                      onClick={() => (i || room ? settings(i) : editProfile())}
                    >
                      <Avatar i={room ? x.avatar : i || profile.avatar} />
                      <div>
                        <b>
                          {room ? (
                            <strong title={x.name}>{x.name}</strong>
                          ) : i ? (
                            x.name
                          ) : (
                            <strong title={profile.bio}>{profile.name}</strong>
                          )}
                          {!!i && (
                            <small className={x.human ? "human" : ""}>
                              {x.human ? "真人" : levels[x.level]}
                            </small>
                          )}
                        </b>
                        <span>{fmt(x.money)}</span>
                      </div>
                      {i === g.dealer && <u>D</u>}
                    </button>
                    {i === 0 ? (
                      <div className="strength">
                        {x.out
                          ? "已弃牌"
                          : labels[type([...x.cards, ...g.board])]}
                      </div>
                    ) : (
                      x.last && (
                        <div className="last">
                          {x.last}
                          {x.bet ? " " + x.bet : ""}
                        </div>
                      )
                    )}
                  </div>
                ),
              )}
            </div>
            <div className={done && room ? "actions room-result" : "actions"}>
              {done && room ? (
                <HandResult
                  openPoints={() => M("我的积分")}
                  live={live}
                  invite={() => M("房间成员")}
                />
              ) : done ? (
                <>
                  <b>{displayResult(g.result, profile)}</b>
                  <button className="primary" onClick={() => reset()}>
                    下一手 <ArrowRight />
                  </button>
                </>
              ) : paused ? (
                <button className="primary" onClick={togglePause}>
                  继续牌局 <Play />
                </button>
              ) : !my ? (
                <>
                  <b>{g.p[g.turn].name} 正在思考…</b>
                  {p.out && !room && (
                    <button
                      onClick={() => {
                        let n = g;
                        while (!n.result) n = act(n, bot(n));
                        commit(n);
                      }}
                    >
                      快速结算
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="sizing">
                    <div>
                      {["1/3 池", "1/2 池", "2/3 池", "满池", "全下"].map(
                        (s, i) => (
                          <button
                            key={s}
                            disabled={locked}
                            onClick={() =>
                              setRaise(
                                i === 4
                                  ? max
                                  : g.high +
                                      Math.round(
                                        (pot(g) + cost) *
                                          [1 / 3, 1 / 2, 2 / 3, 1][i],
                                      ),
                              )
                            }
                          >
                            {s}
                          </button>
                        ),
                      )}
                    </div>
                    <div>
                      <button
                        aria-label="减少加注"
                        disabled={locked || (!warning && raise === min)}
                        onClick={() => setRaise(raise - 10)}
                      >
                        <Minus />
                      </button>
                      <input
                        aria-label="加注金额"
                        type="range"
                        min={min}
                        max={max}
                        value={raise}
                        step="1"
                        disabled={locked}
                        onChange={(e) => setRaise(+e.target.value)}
                      />
                      <button
                        aria-label="增加加注"
                        disabled={locked || (!warning && raise === max)}
                        onClick={() => setRaise(raise + 10)}
                      >
                        <Plus />
                      </button>
                      <label
                        className="raise-input"
                        title={g.high ? "本轮加注到的总额" : "下注金额"}
                      >
                        <input
                          aria-label="自定义下注金额"
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          aria-invalid={!!warning}
                          disabled={locked}
                          value={input}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => A(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") A(null);
                            if (e.key === "Enter" && !warning) e.target.blur();
                          }}
                        />
                        <Pencil />
                      </label>
                    </div>
                  </div>
                  <button className="fold" onClick={() => move(-1)}>
                    弃牌
                  </button>
                  <button className="call" onClick={() => move(g.high)}>
                    {cost ? "跟注 " + fmt(cost) : "过牌"}
                  </button>
                  <button
                    className="primary"
                    disabled={locked || !!warning}
                    onClick={() => move(raise)}
                    aria-live="polite"
                    data-invalid={!!warning}
                  >
                    {locked
                      ? "不可加注"
                      : warning ||
                        (raise === max
                          ? "全下 "
                          : g.high
                            ? "加注到 "
                            : "下注 ") + fmt(raise)}
                  </button>
                </>
              )}
            </div>
          </section>
          <aside>
            <div className="panel">
              <h3>
                <ScrollText />
                行动记录
                <div className="spacer" />
                <span className="live">
                  <em />
                  {done ? "已结束" : paused ? "暂停" : "实时"}
                </span>
              </h3>
              <Log profile={profile} g={g} />
            </div>
            <div className="coach">
              <h3>
                <Lightbulb />
                AI 教练
              </h3>
              <p>{advice(g)}</p>
              {!user.guest && (
                <button onClick={() => P(1)}>
                  查看数据分析 <ChevronRight />
                </button>
              )}
            </div>
          </aside>
        </main>
      ) : (
        <article>
          {page === 2 ? (
            <Course key={user.id} user={user} Cards={Cards} play={() => P(0)} />
          ) : (
            <Analysis history={history} show={show} Cards={Cards}>
              <div className="stats">
                {[
                  "已完成手数",
                  "自愿入池率 VPIP",
                  "翻牌前加注率 PFR",
                  "净赢筹码",
                ].map((s, i) => (
                  <section key={s}>
                    {s}
                    <h2>
                      {
                        [
                          history.length,
                          metric("vpip"),
                          metric("pfr"),
                          fmt(history.reduce((s, h) => s + h.net, 0)),
                        ][i]
                      }
                    </h2>
                  </section>
                ))}
              </div>
              <p>
                入池率和加注率仅统计从翻牌前开始的牌局，已排除开场示例牌局。
              </p>
              <h3>值得复盘的行动</h3>
              <p>
                翻牌后用高牌跟注超过半池的下注共{" "}
                {history.filter((h) => h.stats.chase).length}{" "}
                手。需结合听牌和赔率判断是否合理。
              </p>
              {history
                .filter((h) => h.stats.chase)
                .map((h) => (
                  <button className="entry" key={h.id} onClick={() => show(h)}>
                    第 {h.id} 手 <span>{h.time}</span>
                    <Cards cards={h.p[0].cards} />
                    <div className="spacer" />
                    {h.net > 0 ? "+" : ""}
                    {h.net}
                    <ChevronRight />
                  </button>
                ))}
              {!history.length && (
                <p>完成第一手后，这里会显示本机保存的记录。</p>
              )}
              <button className="primary" onClick={() => P(0)}>
                返回牌桌
              </button>
            </Analysis>
          )}
        </article>
      )}
      {(modal || lobby) && (
        <div className="mask" onClick={closeModal}>
          <section className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>
              {lobby ? "房间成员与邀请" : modal}
              <div className="spacer" />
              {modal !== "好友房间" && (
                <button aria-label="关闭" onClick={closeModal}>
                  <X />
                </button>
              )}
            </h3>
            {lobby ? (
              <Lobby live={live} Avatar={Avatar} close={() => M("")} />
            ) : modal === "我的积分" && room ? (
              <PointDetails live={live} close={closeModal} />
            ) : modal === "好友房间" ? (
              <Join live={live} profile={profile} guest={user.guest} />
            ) : modal === "编辑个人资料" ? (
              <Profile
                user={user}
                leave={leave}
                profile={profile}
                Avatar={Avatar}
                onSave={setProfile}
                close={() => M("")}
              />
            ) : modal.includes("设置") ? (
              <>
                <p>6 人桌 · 每人 2,000 筹码 · 盲注 10 / 20</p>
                {draft.map((x, j) => (
                  <div className="option" key={j}>
                    <Avatar i={j + 1} />
                    {names[j + 1]}
                    <div className="spacer" />
                    {[...levels, "空座"].map((s, k) => (
                      <button
                        key={s}
                        className={(x ?? 3) === k ? "selected" : ""}
                        onClick={() =>
                          D(
                            draft.map((y, l) =>
                              l === j ? (k === 3 ? null : k) : y,
                            ),
                          )
                        }
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                ))}
                <p>重新开训练桌会放弃未完成的牌局。</p>
                <button
                  className="primary"
                  disabled={draft.every((x) => x == null)}
                  onClick={() => reset(draft)}
                >
                  <RotateCcw />
                  重新开桌
                </button>
              </>
            ) : modal === "我的手牌" ? (
              <>
                <Cards cards={p.cards} />
                <p>{advice(g)}</p>
              </>
            ) : (
              <>
                <Cards cards={review.p[0].cards} />
                <p>{advice(review)}</p>
                <Log profile={profile} g={review} />
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<Access App={App} />);
