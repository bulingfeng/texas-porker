import { test } from "node:test";
import assert from "node:assert/strict";
import { createRooms } from "./rooms.js";
import { decisions } from "./review.js";
function client(connect, sessionId) {
  const c = connect((view) => (c.view = structuredClone(view)), sessionId);
  c.send = (cmd, extra = {}) => c.receive({ cmd, ...extra });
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
