export const names = ["我", "Mochi", "Leo", "Panda", "Luna", "Rocky"];
export const rounds = ["翻牌前", "翻牌", "转牌", "河牌", "结算"];
export const levels = ["简单", "中等", "困难"];
const ranks = "--23456789TJQKA";
export const rank = (c) => ranks.indexOf(c[0]);
export const labels = [
  "高牌",
  "一对",
  "两对",
  "三条",
  "顺子",
  "同花",
  "葫芦",
  "四条",
  "同花顺",
];
function five(cards) {
  let v = cards.map(rank),
    n = (x) => v.filter((y) => x === y).length;
  let a = [...new Set(v)].sort((x, y) => n(y) - n(x) || y - x);
  let flush = cards.every((c) => c[1] === cards[0][1]);
  let straight =
    a.length === 5 && (a[0] - a[4] === 4 || a.join() === "14,5,4,3,2");
  if (straight && a[0] === 14 && a[1] === 5) a.shift();
  let t =
    straight && flush
      ? 8
      : n(a[0]) === 4
        ? 7
        : n(a[0]) === 3 && a.length === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : n(a[0]) === 3
                ? 3
                : a.length === 3
                  ? 2
                  : a.length === 4
                    ? 1
                    : 0;
  return [0, 1, 2, 3, 4].reduce((s, i) => s * 15 + (a[i] || 0), t);
}
export function score(c) {
  if (c.length <= 5) return five(c);
  return Math.max(...c.map((_, i) => score(c.filter((_, j) => i !== j))));
}
export const type = (c) =>
  c.length < 5 ? +(rank(c[0]) === rank(c[1])) : Math.floor(score(c) / 15 ** 5);
export const pot = (g) => g.p.reduce((s, p) => s + p.total, 0);
export function start(id = 1, seats = [1, 1, 1, 1, 1], demo = false, balances) {
  let fixed = demo
    ? "As Ks 7h 2d Qh Qc Ad Jd 9c 3c 8d 9s Kh 8s 4c".split(" ")
    : [];
  let deck = [...ranks.slice(2)]
    .flatMap((v) => [..."shdc"].map((s) => v + s))
    .filter((c) => !fixed.includes(c));
  for (let i = deck.length - 1; i; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  deck.unshift(...fixed);
  let p = names.map((name, i) => ({
    name: balances ? "座位" + (i + 1) : name,
    cards: deck.splice(0, 2),
    startingMoney: balances?.[i] ?? 2000,
    money: balances?.[i] ?? 2000,
    level: seats[i - 1],
    out: i > 0 && seats[i - 1] == null,
    bet: 0,
    total: 0,
    last: "",
  }));
  let g = {
    id,
    p,
    deck,
    board: [],
    logs: [],
    street: 0,
    high: 20,
    min: 20,
    stats: {},
    dealer: 0,
  };
  const next = (i) => (p[(i + 1) % 6].out ? next((i + 1) % 6) : (i + 1) % 6);
  for (let k = 0; k < (demo ? 4 : (id - 1) % 6); k++) g.dealer = next(g.dealer);
  let sb = p.filter((x) => !x.out).length === 2 ? g.dealer : next(g.dealer),
    bb = next(sb);
  g.sb = sb;
  g.bb = bb;
  g.logs.push({ r: 0 });
  pay(g, sb, 10, "小盲");
  pay(g, bb, 20, "大盲");
  if (balances) return advance(g, bb);
  g.turn = next(bb);
  if (demo) {
    for (let [i, b] of [
      [1, 0],
      [2, 60],
      [3, 60],
      [4, 0],
      [5, 50],
      [0, 40],
    ]) {
      if (!b) {
        p[i].out = true;
        p[i].last = "弃牌";
        g.logs.push({ i, a: "弃牌" });
      } else pay(g, i, b, i === 2 ? "加注" : "跟注");
    }
    flop(g);
    pay(g, 5, 80, "下注");
    p[5].done = true;
    g.high = g.min = 80;
    g.turn = 0;
    g.demo = true;
  }
  return g;
}
function pay(g, i, b, a) {
  let p = g.p[i];
  const blind = a === "小盲" || a === "大盲";
  b = Math.min(b, p.money);
  p.money -= b;
  p.total += b;
  p.bet += b;
  p.last = p.money ? a : "全下";
  g.logs.push({ i, a: blind ? a : p.last, b });
}
function flop(g) {
  g.street++;
  g.board.push(...g.deck.splice(0, g.street === 1 ? 3 : 1));
  g.min = 20;
  g.high = 0;
  g.logs.push({ r: g.street, cards: g.board.slice() });
  g.p.forEach((p) => {
    p.bet = 0;
    p.done = false;
    if (!p.out) p.last = "";
  });
}
function finish(g) {
  let active = g.p.filter((p) => !p.out),
    wins = {},
    prev = 0;
  for (let cap of [...new Set(g.p.map((p) => p.total))].sort((a, b) => a - b)) {
    let pool = g.p.filter((p) => p.total >= cap),
      amount = (cap - prev) * pool.length;
    prev = cap;
    if (!amount) continue;
    let eligible = active.length === 1 ? active : pool.filter((p) => !p.out);
    let best =
      active.length === 1
        ? 0
        : Math.max(...eligible.map((p) => score([...g.board, ...p.cards])));
    let winners = eligible.filter(
      (p) => !best || score([...g.board, ...p.cards]) === best,
    );
    winners.forEach((p, j) => {
      let n =
        Math.floor(amount / winners.length) +
        (j < amount % winners.length ? 1 : 0);
      p.money += n;
      wins[p.name] = (wins[p.name] || 0) + n;
    });
  }
  g.result = Object.entries(wins)
    .map(([s, n]) => s + " +" + n)
    .join(" · ");
  g.net = g.p[0].money - g.p[0].startingMoney;
  g.turn = -1;
  g.show = active.length > 1;
  g.logs.push({ r: 4, a: g.result });
  return g;
}
export function act(old, target) {
  let g = structuredClone(old),
    i = g.turn,
    p = g.p[i],
    due = g.high - p.bet;
  if (target < 0) {
    p.out = true;
    p.last = "弃牌";
    g.logs.push({ i, a: "弃牌" });
  } else {
    let b = Math.min(p.money, target - p.bet),
      raise = p.bet + b - g.high;
    if (!i) {
      if (!g.street && b) g.stats.vpip = true;
      if (!g.street && raise > 0) g.stats.pfr = true;
      if (
        g.street &&
        due > pot(g) * 0.5 &&
        type([...p.cards, ...g.board]) === 0 &&
        raise <= 0
      )
        g.stats.chase = true;
    }
    pay(g, i, b, raise > 0 ? (g.high ? "加注" : "下注") : b ? "跟注" : "过牌");
    if (raise >= g.min) g.p.forEach((x) => (x.done = false));
    if (raise > 0) {
      g.high = p.bet;
      g.min = Math.max(g.min, raise);
    }
  }
  g.logs.at(-1).due = Math.min(due, old.p[i].money);
  p.done = true;
  return advance(g, i);
}
function advance(g, i) {
  while (true) {
    let active = g.p.filter((p) => !p.out);
    if (active.length === 1) return finish(g);
    let can = active.filter((p) => p.money);
    // If the big blind was short and nobody else can act, only the actual
    // outstanding wager needs a response. Otherwise the full blind applies.
    if (can.length === 1 && !g.street)
      g.high = Math.max(...active.map((p) => p.bet));
    for (let k = 1; k <= 6; k++) {
      let j = (i + k) % 6,
        x = g.p[j];
      if (
        !x.out &&
        x.money &&
        (x.bet < g.high || (!x.done && can.length > 1))
      ) {
        g.turn = j;
        return g;
      }
    }
    if (g.street === 3) return finish(g);
    flop(g);
    i = g.dealer;
  }
}
export function bot(g) {
  let p = g.p[g.turn],
    d = p.level,
    [a, b] = p.cards.map(rank),
    cost = g.high - p.bet;
  let strength = g.street
    ? [0.22, 0.54, 0.74, 0.88, 0.93, 0.96, 0.98, 1, 1][
        type([...p.cards, ...g.board])
      ]
    : a === b
      ? 0.85
      : (a + b) / 35 + (p.cards[0][1] === p.cards[1][1] ? 0.09 : 0);
  let value = strength + Math.random() * (0.68 - 0.2 * d);
  if (cost && value < 0.23 + (cost / (cost + pot(g))) * (0.65 + 0.32 * d))
    return -1;
  if (
    !p.done &&
    g.high < 300 &&
    value > 0.75 &&
    Math.random() < 0.14 + 0.15 * d
  )
    return (
      g.high +
      Math.max(g.min, Math.round((pot(g) * (0.25 + 0.16 * d)) / 10) * 10)
    );
  return g.high;
}
