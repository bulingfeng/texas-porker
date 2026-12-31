import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { start, act, bot, pot, type } from "./game.js";

const assert = (condition, message) => {
  if (!condition) throw Error(message);
};
function createLock(password) {
  if (password == null || password === "") return null;
  assert(typeof password === "string" && password.length <= 64, "房间密码最多 64 个字符");
  assert(password.trim(), "房间密码不能全为空格");
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return { salt, hash };
}
function verifyPassword(lock, password) {
  if (!lock) return;
  assert(password, "请输入房间密码");
  assert(
    typeof password === "string" &&
      password.length <= 64 &&
      timingSafeEqual(lock.hash, scryptSync(password, lock.salt, 32)),
    "房间密码错误，请重试",
  );
}
function identity(profile, room) {
  const name =
    (typeof profile?.name === "string" ? profile.name : "玩家")
      .trim()
      .slice(0, 12) || "玩家";
  const value = profile?.avatar;
  const avatar =
    (Number.isInteger(value) && value >= 0 && value <= 5) ||
    (typeof value === "string" &&
      value.length < 400000 &&
      /^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(value))
      ? value
      : 0;
  let label = name,
    n = 2;
  while (room.members.some((m) => m.name === label))
    label = name + " (" + n++ + ")";
  return { name: label, avatar };
}

// A missing seat belongs to a bot. A null seat is a disconnected human
// under bot management and must never be handed to another player.
function takeSeat(r, member) {
  const g = r.game;
  if (!g || g.result || r.dealt.has(member.sessionId)) return;
  const eligible = (i) =>
    r.seats[i] === undefined && g.p[i].level != null && !g.p[i].out && g.p[i].money > 0;
  const seat = eligible(g.turn) ? g.turn : g.p.findIndex((_, i) => eligible(i));
  if (seat < 0) return;
  const player = g.p[seat];
  for (const log of g.logs) {
    if (log.i === seat) log.aiName = player.label;
  }
  player.label = member.name;
  r.seats[seat] = member;
  r.stats[seat] = {};
  r.dealt.add(member.sessionId);
}

function advance(r, amount) {
  const g = (r.game = act(r.game, amount));
  if (!g.result) return;
  g.result = g.result.replace(/座位([1-6])(?= \+)/g, (_, n) => g.p[+n - 1].label);
  g.logs.at(-1).a = g.result;
}

export function createRooms(inviteBase) {
  const rooms = new Map();
  function snapshot(r, m) {
    const me = r.seats.indexOf(m),
      g = r.game;
    let game = null;
    if (g && me >= 0) {
      const rotate = (i) => (i - me + 6) % 6;
      const { deck, ...visible } = g;
      const players = g.p.map((_, k) => {
        const i = (k + me) % 6,
          p = g.p[i],
          who = r.seats[i];
        const human = !!who && r.members.includes(who);
        return {
          ...p,
          name: human ? who.name : p.name.endsWith("·托管") ? p.name : p.label,
          avatar: who?.avatar ?? i,
          human,
          cards: i === me || (g.show && !p.out) ? p.cards : [],
        };
      });
      game = {
        ...visible,
        p: players,
        net: players[0].money - 2000,
        stats: r.stats[me],
        turn: g.turn < 0 ? -1 : rotate(g.turn),
        dealer: rotate(g.dealer),
        bb: rotate(g.bb),
        sb: rotate(g.sb),
        logs: g.logs.map((l) => (l.i == null ? l : { ...l, i: rotate(l.i) })),
        online: true,
      };
    }
    return {
      code: r.code,
      link: inviteBase + "/?room=" + r.code,
      host: m === r.members[0],
      members: r.members.map((w) => ({
        name: w.name,
        avatar: w.avatar,
        me: w === m,
        waiting: !!g && !r.seats.includes(w),
      })),
      level: r.level,
      game,
      playing: !!g && !g.result,
      paused: r.paused,
      version: r.version,
    };
  }
  function update(r) {
    clearTimeout(r.timer);
    r.version++;
    if (r.members.length !== 1 || r.game?.result) r.paused = false;
    for (const m of r.members) m.send(snapshot(r, m));
    const g = r.game;
    if (!g || g.result || r.paused || r.members.includes(r.seats[g.turn]))
      return;
    const version = r.version;
    r.timer = setTimeout(() => {
      if (!r.members.length || version !== r.version || r.seats[g.turn]) return;
      advance(r, bot(g));
      update(r);
    }, 780);
    r.timer.unref?.();
  }
  function connect(send, sessionId = Symbol()) {
    let r, m;
    function leave() {
      if (!r) return;
      r.members = r.members.filter((x) => x !== m);
      const i = r.seats.indexOf(m);
      if (i >= 0) {
        r.seats[i] = null;
        r.game.p[i].level = 1;
        r.game.p[i].name = m.name + "·托管";
      }
      if (!r.members.length) {
        clearTimeout(r.timer);
        rooms.delete(r.code);
      } else update(r);
      r = null;
    }
    function receive(msg) {
      const { cmd, profile, level } = msg;
      if (!r) {
        assert(cmd === "create" || cmd === "join", "请先进入房间");
        if (cmd === "create") {
          const code = randomBytes(6).toString("hex");
          r = {
            code,
            lock: createLock(msg.password),
            level: [0, 1, 2].includes(level) ? level : null,
            version: 0,
            members: [],
            seats: [],
          };
          rooms.set(code, r);
        } else {
          const target = rooms.get(msg.code);
          assert(target, "房间不存在或已关闭");
          verifyPassword(target.lock, msg.password);
          assert(!target.members.some((w) => w.sessionId === sessionId), "你已在此房间");
          assert(target.members.length < 6, "房间已满");
          r = target;
        }
        m = { ...identity(profile, r), send, sessionId };
        r.members.push(m);
        takeSeat(r, m);
      } else if (cmd === "start") {
        assert(m === r.members[0], "仅房主可以发牌");
        assert(!r.game || r.game.result, "当前牌局还未结束");
        assert(
          r.members.length >= 2 || r.level !== null,
          "等待至少一位朋友加入",
        );
        r.seats = r.members.slice();
        r.dealt = new Set(r.members.map((w) => w.sessionId));
        r.stats = r.seats.map(() => ({}));
        const seats = Array.from({ length: 5 }, (_, i) =>
          r.seats[i + 1] ? 1 : r.level,
        );
        const g = start((r.game?.id || 0) + 1, seats);
        g.p.forEach((p, i) => {
          p.level = i === 0 ? 1 : p.level;
          p.name = "座位" + (i + 1);
          p.label =
            r.seats[i]?.name ||
            ["我", "Mochi", "Leo", "Panda", "Luna", "Rocky"][i];
        });
        r.game = g;
        r.paused = false;
      } else if (cmd === "pause") {
        assert(
          r.members.length === 1 && r.game && !r.game.result,
          "多人对局无法暂停",
        );
        r.paused = !r.paused;
      } else if (cmd === "move") {
        const g = r.game;
        assert(
          g && !g.result && !r.paused && r.seats[g.turn] === m,
          "现在不能行动",
        );
        assert(msg.hand === g.id && msg.step === g.logs.length, "牌局已更新");
        const a = msg.amount,
          p = g.p[g.turn],
          max = p.money + p.bet;
        assert(
          Number.isInteger(a) &&
            (a === -1 ||
              a === g.high ||
              (!p.done &&
                a > g.high &&
                a <= max &&
                (a === max || a >= g.high + g.min))),
          "无效的下注金额",
        );
        const s = r.stats[g.turn];
        if (!g.street && a > p.bet) s.vpip = true;
        if (!g.street && a > g.high) s.pfr = true;
        if (
          g.street &&
          a === g.high &&
          a - p.bet > pot(g) * 0.5 &&
          !type([...p.cards, ...g.board])
        )
          s.chase = true;
        advance(r, a);
      } else throw Error("不支持的操作");
      update(r);
    }
    return { receive, leave };
  }
  return connect;
}
