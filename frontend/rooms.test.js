import { test } from "node:test";
import assert from "node:assert/strict";
import { createRooms } from "./rooms.js";
import { decisions } from "./review.js";
function client(connect, sessionId) {
  const c = connect((view) => (c.view = structuredClone(view)), sessionId);
  c.send = (cmd, extra = {}) => c.receive({ cmd, version: c.view?.version, ...extra });
  c.buy = (amount, extra = {}) =>
    c.send("rebuy", {
      amount,
      purchaseSeq: c.view.purchaseSeq,
      hand: c.view.game?.id,
      ...extra,
    });
  c.move = (amount) =>
    c.send("move", {
      amount,
      hand: c.view.game.id,
      step: c.view.game.logs.length,
    });
  return c;
}
test("joining automatically resumes, disables pausing and immediately replaces a bot", () => {
  const connect = createRooms("http://localhost:5180");
  const a = client(connect),
    b = client(connect);
  a.send("create", { level: 1 });
  a.send("start");
  a.send("pause");
  assert.equal(a.view.paused, true);
  b.send("join", { code: a.view.code });
  assert.equal(a.view.paused, false);
  assert.equal(b.view.game.turn, 0);
  assert.equal(b.view.game.p[0].cards.length, 2);
  assert.throws(() => a.send("pause"), /多人/);
  assert.throws(() => b.send("pause"), /多人/);
  b.leave();
  a.send("pause");
  assert.equal(a.view.paused, true);
  a.leave();
});
test("two humans play a complete hand, cards stay private and ownership transfers", () => {
  const connect = createRooms("http://localhost:5180");
  const a = client(connect),
    b = client(connect);
  a.send("create");
  assert.throws(() => a.send("start"));
  b.send("join", { code: a.view.code });
  a.send("start");
  assert.equal(a.view.game.p[1].cards.length, 0);
  assert.equal(b.view.game.p[0].cards.length, 2);
  assert.equal(b.view.game.p[5].cards.length, 0);
  assert.equal(b.view.game.deck, undefined);
  assert.throws(() => b.move(20));
  assert.throws(() => a.move(21));
  for (let i = 0; i < 8; i++) {
    const c = a.view.game.turn === 0 ? a : b;
    c.move(c.view.game.high);
  }
  assert.ok(a.view.game.result);
  assert.equal(a.view.game.net + b.view.game.net, 0);
  assert.equal(b.view.game.p[5].cards.length, 2);
  a.leave();
  assert.equal(b.view.host, true);
  b.leave();
});

test("AC-04/05 public links exclude passwords and two guests must each pass verification", (t) => {
  const base = "http://192.168.5.32:8080";
  const connect = createRooms(base);
  const host = client(connect);
  t.after(host.leave);
  const password = "朋友一起玩！";
  host.send("create", { password, level: 0 });
  host.send("start");
  const { code, link } = host.view;
  assert.equal(link, base + "/?room=" + code);
  assert.ok(!JSON.stringify(host.view).includes(password));
  for (let i = 1; i <= 2; i++) {
    const guest = client(connect);
    t.after(guest.leave);
    const before = host.view;
    assert.throws(() => guest.send("join", { code }), /请输入房间密码/);
    assert.throws(() => guest.send("join", { code, password: "wrong" }), /密码错误/);
    assert.equal(guest.view, undefined);
    assert.equal(host.view, before);
    guest.send("join", { code, password });
    assert.equal(host.view.members.length, i + 1);
    assert.ok(!JSON.stringify(guest.view).includes(password));
    assert.deepEqual(guest.view.game.p.map(p => p.cards.length), [2, 0, 0, 0, 0, 0]);
  }
});

test("AC-06/07 one deal, original cards and stacks, no late timer or repeated move", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  // Leave the shuffled deck in canonical order so we know the exact hole cards.
  t.mock.method(Math, "random", () => 0.999);
  const connect = createRooms("http://192.168.5.32:8080");
  const host = client(connect);
  t.after(host.leave);
  host.send("create", { level: 1 });
  host.send("start");
  const { game: before, code } = host.view;
  assert.equal(before.turn, 3);
  const guests = [];
  for (let i = 0; i < 5; i++) {
    const guest = client(connect, "session-" + i);
    t.after(guest.leave);
    guest.send("join", { code, profile: { name: "朋友" + i } });
    guests.push(guest);
  }
  const first = guests[0];
  assert.deepEqual(first.view.game.p[0].cards, ["3d", "3c"]);
  assert.equal(first.view.game.turn, 0);
  assert.deepEqual(first.view.game.p.slice(1).map(p => p.cards), [[], [], [], [], []]);
  const table = g => ({
    id: g.id, board: g.board, turn: g.turn, high: g.high, dealer: g.dealer,
    players: g.p.map(({ money, bet, total, out }) => ({ money, bet, total, out })),
  });
  t.mock.timers.tick(3000);
  assert.deepEqual(table(host.view.game), table(before));
  assert.equal(host.view.game.logs.length, before.logs.length);
  const people = [host, ...guests];
  assert.equal(new Set(people.flatMap(c => c.view.game.p[0].cards)).size, 12);
  assert.throws(() => client(connect).send("join", { code }), /已满/);
  assert.throws(() => host.move(20), /现在不能行动/);
  const move = { hand: before.id, step: before.logs.length, amount: 20 };
  first.send("move", move);
  assert.throws(() => first.send("move", move), /现在不能行动/);
  for (let k = 0; k < 5; k++) people.find(c => c.view.game.turn === 0).move(-1);
  assert.match(host.view.game.result, /朋友0 \+50/);
  assert.equal(first.view.game.net, 30);
  assert.equal(people.reduce((total, c) => total + c.view.game.net, 0), 0);
  assert.equal(first.view.game.logs.filter(l => l.r === 4).length, 1);
  assert.throws(() => first.send("move", move));
});

test("AC-07 reconnect cannot occupy a second seat or see another hand", (t) => {
  const connect = createRooms("http://localhost");
  const host = client(connect, "host");
  const b = client(connect, "B");
  const retry = client(connect, "B");
  t.after(host.leave);
  t.after(retry.leave);
  host.send("create", { level: 2 });
  host.send("start");
  const { code } = host.view;
  b.send("join", { code });
  assert.throws(() => retry.send("join", { code }), /已在此房间/);
  assert.ok(!retry.view);
  b.leave();
  retry.send("join", { code });
  assert.equal(retry.view.game, null);
  assert.equal(retry.view.members.find(m => m.me).waiting, true);
  const next = client(connect, "C");
  t.after(next.leave);
  next.send("join", { code });
  assert.equal(host.view.game.p[3].human, false);
  assert.match(host.view.game.p[3].name, /托管/);
  assert.equal(host.view.game.p[1].human, true);
  assert.throws(() => retry.send("move", { amount: 20, hand: 1, step: 3 }));
});

for (const fold of [true, false]) {
  test("AC-08 only remaining bot " + (fold ? "folded" : "all-in") + ", wait until next hand", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(Math, "random", () => fold ? 0 : 0.999);
    const connect = createRooms("http://localhost");
    const players = Array.from({ length: 6 }, () => client(connect));
    for (const p of players) t.after(p.leave);
    const [host, , , third, fourth, last] = players;
    host.send("create", { level: 1 });
    const { code } = host.view;
    for (const p of players.slice(1, 5)) p.send("join", { code });
    host.send("start");
    third.move(2000);
    fourth.move(-1);
    t.mock.timers.tick(780);
    const bot = host.view.game.p[5];
    assert.equal(bot.out, fold);
    assert.equal(bot.money, fold ? 2000 : 0);
    last.send("join", { code });
    assert.equal(last.view.game, null);
    assert.equal(host.view.game.p[5].human, false);
    for (const p of players.slice(0, 3)) p.move(-1);
    assert.ok(host.view.game.result);
    host.send("start");
    assert.equal(last.view.game.id, 2);
    assert.equal(last.view.game.p[0].human, true);
  });
}

test("AC-06 flop takeover carries previous bets but excludes AI moves from coaching", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(Math, "random", () => 0.999);
  const connect = createRooms("http://localhost");
  const players = Array.from({ length: 6 }, () => client(connect));
  for (const p of players) t.after(p.leave);
  const [host, , , third, fourth, last] = players;
  host.send("create", { level: 1 });
  const { code } = host.view;
  for (const p of players.slice(1, 5)) p.send("join", { code });
  host.send("start");
  third.move(20);
  fourth.move(20);
  t.mock.timers.tick(780);
  for (const p of players.slice(0, 3)) p.move(20);
  const flop = host.view.game;
  assert.equal(flop.street, 1);
  last.send("join", { code });
  assert.deepEqual(last.view.game.board, flop.board);
  assert.deepEqual(last.view.game.p[0].cards, ["4d", "4c"]);
  assert.equal(last.view.game.p[0].total, 20);
  assert.equal(last.view.game.p[0].money, 1980);
  assert.equal(last.view.game.logs.find(l => l.i === 0).aiName, "Rocky");
  assert.deepEqual(last.view.game.stats, {});
  assert.deepEqual(decisions(last.view.game), []);
  for (const p of players.slice(1, 5)) p.move(0);
  last.move(0);
  const moves = decisions(last.view.game);
  assert.equal(moves.length, 1);
  assert.equal(moves[0].pool, 120);
  assert.equal(moves[0].action, "过牌");
});

test("REQ-010 房间密码仅接受最长 32 字符的字符串，入房后不向成员公开", () => {
  const connect = createRooms("http://localhost");
  const a = client(connect),
    b = client(connect);
  for (const password of [false, 1, [], null, "x".repeat(33)])
    assert.throws(() => a.send("create", { password }), /密码/);
  const password = "x".repeat(32);
  a.send("create", { password });
  b.send("join", { code: a.view.code, password });
  a.send("start");
  for (const c of [a, b]) assert(!JSON.stringify(c.view).includes(password));
  a.leave();
  b.leave();
});

test("REQ-016 每手按实际余额扣盲，补充分离，离房后重新统计", (t) => {
  t.mock.method(Math, "random", () => 0.42);
  const connect = createRooms("http://localhost");
  const a = client(connect),
    b = client(connect);
  a.send("create", { profile: { name: "甲" } });
  const code = a.view.code;
  b.send("join", { code, profile: { name: "乙" } });
  const balances = () => a.view.members.map((m) => m.balance);
  assert.deepEqual(balances(), [2000, 2000]);
  a.send("start");
  a.move(2000);
  assert.equal(a.view.game.p[0].money, 0);
  assert.throws(() => a.buy(2000), /结算/);
  assert.equal(a.view.sessionNet, 0);
  b.move(2000);
  assert.deepEqual(balances(), [4000, 0]);
  assert.equal(b.view.game.net, -2000);
  assert.equal(b.view.sessionNet, -2000);
  assert.equal(a.view.sessionNet, 2000);
  assert.throws(() => a.send("start"), /补充/);
  assert.throws(() => b.buy(2000, { hand: 0 }), /牌局/);
  b.buy(2000);
  assert.throws(() => b.buy(2000, { purchaseSeq: 0 }), /重复/);
  assert.deepEqual(balances(), [4000, 2000]);
  assert.equal(b.view.game.p[0].money, 2000);
  assert.equal(b.view.game.net, -2000);
  assert.equal(b.view.sessionNet, -2000);
  a.send("start");
  assert.deepEqual(
    a.view.game.p.slice(0, 2).map((p) => p.money),
    [3980, 1990],
  );
  b.move(100);
  a.move(100);
  a.move(-1);
  assert.equal(b.view.game.net, 100);
  assert.equal(b.view.sessionNet, -1900);
  assert.equal(a.view.sessionNet, 1900);
  assert.deepEqual(balances(), [3900, 2100]);
  b.leave();
  b.send("join", { code, profile: { name: "乙" } });
  assert.equal(b.view.sessionNet, 0);
  assert.equal(a.view.sessionNet, 1900);
  assert.deepEqual(balances(), [3900, 2000]);
  a.send("start");
  assert.deepEqual(
    a.view.game.p.slice(0, 2).map((p) => p.money),
    [3890, 1980],
  );
  a.move(-1);
  assert.equal(a.view.game.net, -10);
  assert.equal(b.view.sessionNet, 10);
  a.leave();
  b.leave();
});

test("REQ-017 等待桌、候座、结算后按金额购买，仅更新本人且防重", () => {
  const connect = createRooms("http://localhost");
  const a = client(connect),
    b = client(connect),
    c = client(connect);
  a.send("create");
  const code = a.view.code;
  b.send("join", { code });
  const balances = () => a.view.members.map((m) => m.balance);
  assert.equal(a.view.purchaseSeq, 0);
  const before = a.view;
  for (const amount of [
    0,
    undefined,
    "1000",
    "",
    null,
    false,
    NaN,
    Infinity,
    -1,
    1.25,
    Number.MAX_SAFE_INTEGER,
    Number.MAX_SAFE_INTEGER + 1,
  ])
    assert.throws(() => a.buy(amount), /范围|正整数/);
  assert.throws(() => a.send("rebuy", { amount: 1000 }), /重复/);
  assert.equal(a.view, before);
  let expected = 2000;
  for (const amount of [1000, 3000, 5000, 123]) {
    const seq = a.view.purchaseSeq;
    a.buy(amount);
    expected += amount;
    assert.equal(a.view.purchaseSeq, seq + 1);
    assert.equal(b.view.purchaseSeq, 0);
    assert.throws(() => a.buy(amount, { purchaseSeq: seq }), /重复/);
    assert.deepEqual(balances(), [expected, 2000]);
    assert.equal(a.view.sessionNet, 0);
  }
  a.send("start");
  assert.equal(a.view.game.p[0].startingMoney, expected);
  c.send("join", { code });
  const active = a.view;
  assert.throws(() => a.buy(3000), /结算/);
  assert.throws(() => c.buy(5000), /结算/);
  assert.equal(a.view, active);
  a.move(-1);
  assert.equal(a.view.game.net, -10);
  assert.equal(c.view.game, null);
  c.buy(5000);
  b.buy(1000);
  a.buy(5);
  assert.deepEqual(balances(), [expected - 5, 3010, 7000]);
  assert.equal(a.view.game.p[0].money, expected - 5);
  assert.equal(a.view.game.net, -10);
  assert.equal(a.view.sessionNet, -10);
  assert.equal(b.view.sessionNet, 10);
  assert.equal(c.view.sessionNet, 0);
  a.send("start");
  assert.equal(c.view.game.p[0].startingMoney, 7000);
  for (const p of [a, b, c]) p.leave();
});

test("REQ-027 发牌和购买拒绝过期请求，离房重入后旧购买不能重新到账", (t) => {
  const connect = createRooms("http://localhost");
  const a = client(connect, "A"), b = client(connect, "B");
  t.after(a.leave);
  t.after(b.leave);
  a.send("create");
  const code = a.view.code;
  b.send("join", { code });
  const buy = { cmd: "rebuy", version: b.view.version, purchaseSeq: 0, amount: 3000 };
  b.receive(buy);
  assert.equal(b.view.members[1].balance, 5000);
  b.leave();
  b.send("join", { code });
  assert.throws(() => b.receive(buy), /已更新/);
  assert.equal(b.view.members[1].balance, 2000);
  const deal = { cmd: "start", version: a.view.version };
  assert.throws(() => b.receive(deal), /房主/);
  a.receive(deal);
  a.move(-1);
  const settled = a.view;
  assert.throws(() => a.receive(deal), /已更新/);
  assert.throws(() => a.receive({ cmd: "start" }), /已更新/);
  assert.equal(a.view, settled);
  assert.equal(a.view.sessionNet, -10);
  assert.equal(b.view.sessionNet, 10);
});

test("REQ-027 分阶段投入与本手净额、累计盈亏及购买金额分别计算", (t) => {
  const connect = createRooms("http://localhost");
  const a = client(connect), b = client(connect);
  t.after(a.leave);
  t.after(b.leave);
  a.send("create");
  b.send("join", { code: a.view.code });
  a.buy(1000);
  a.send("start");
  a.move(60);
  b.move(60);
  for (const [street, bet, invested] of [[1, 40, 100], [2, 75, 175]]) {
    assert.equal(a.view.game.street, street);
    b.move(bet);
    a.move(bet);
    assert.equal(a.view.game.p[0].total, invested);
    assert.equal(a.view.game.p[0].bet, 0);
    assert.equal(a.view.game.p[0].money, 3000 - invested);
    assert.equal(a.view.sessionNet, 0);
  }
  b.move(100);
  a.move(-1);
  assert.equal(a.view.game.net, -175);
  assert.equal(b.view.game.net, 175);
  b.buy(123);
  assert.equal(b.view.sessionNet, 175);
  assert.equal(b.view.members[1].balance, 2298);
  a.send("start");
  b.move(-1);
  assert.equal(b.view.game.net, -10);
  assert.equal(b.view.sessionNet, 165);
  assert.equal(a.view.sessionNet, -165);
});

test("REQ-033 真人房锁定档位，入座、移交、下一手不能覆盖", t => {
  const connect = createRooms("http://localhost");
  for (const bigBlind of [20, 100, 200]) {
    const a = client(connect), b = client(connect), c = client(connect);
    for (const player of [a, b, c]) t.after(player.leave);
    for (const invalid of ["100", 50, 100.5, false, null, [100], {}, 0])
      assert.throws(() => a.send("create", { bigBlind: invalid }), /盲注/);
    assert.throws(() => a.send("create", { bigBlind, smallBlind: 1 }), /盲注/);
    a.send("create", { bigBlind });
    const { code } = a.view;
    assert.equal(a.view.bigBlind, bigBlind);
    assert.throws(() => b.send("join", { code, bigBlind: 20 }), /盲注/);
    assert.equal(a.view.members.length, 1);
    b.send("join", { code });
    assert.equal(b.view.bigBlind, bigBlind);
    assert.throws(() => b.send("start", { bigBlind: 100 }), /盲注/);
    a.send("start");
    const before = a.view;
    assert.equal(before.game.bigBlind, bigBlind);
    const move = { amount: bigBlind, hand: before.game.id, step: before.game.logs.length };
    assert.throws(() => a.send("move", { ...move, bigBlind: 100 }), /盲注/);
    assert.throws(() => a.move(2 * bigBlind - 1), /下注金额/);
    assert.equal(a.view, before);
    a.move(2 * bigBlind);
    assert.equal(b.view.game.high, 2 * bigBlind);
    b.move(-1);
    c.send("join", { code });
    assert.equal(c.view.bigBlind, bigBlind);
    a.leave();
    assert.equal(b.view.host, true);
    assert.throws(() => b.send("start", { bigBlind: 200 }), /盲注/);
    b.send("start");
    assert.equal(c.view.game.bigBlind, bigBlind);
    assert.equal(c.view.game.high, bigBlind);
    assert.equal(c.view.game.p[0].money, 2000 - bigBlind / 2);
  }
});
