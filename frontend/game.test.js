import test from "node:test";
import assert from "node:assert/strict";
import { start, act, bot, type, score, pot } from "./game.js";
test("showdown and low ace straight", () => {
  assert.equal(type("As 2s 3s 4s 5s Kd Ks".split(" ")), 8);
  assert.ok(
    score("As 2d 3c 4s 5c".split(" ")) < score("2d 3c 4s 5c 6h".split(" ")),
  );
});
test("demo, call and reraise", () => {
  let g = start(1, undefined, true);
  assert.equal(pot(g), 320);
  g = act(act(act(g, 80), 200), 200);
  g = act(g, 200);
  assert.equal(g.turn, 0);
  assert.equal(g.p[0].done, false);
});
test("2–6 players with calls and all-ins conserve chips", () => {
  for (let k = 1; k <= 300; k++) {
    let g = start(
      k,
      Array.from({ length: 5 }, (_, i) => (i <= k % 5 ? i % 3 : null)),
    );
    for (let n = 0; !g.result; n++) {
      assert.ok(n < 100);
      g = act(g, g.turn ? bot(g) : k % 7 === 0 ? 2000 : g.high);
    }
    assert.equal(
      g.p.reduce((s, p) => s + p.money, 0),
      12000,
    );
  }
});

test("REQ-016 短盲不透支、自动发完公共牌，边池分层及未跟注余额守恒", () => {
  const headsUp = [1, null, null, null, null];
  for (const stacks of [
    [5, 100],
    [7, 8],
    [100, 8],
  ]) {
    const hand = start(1, headsUp, false, stacks);
    assert.ok(hand.result);
    assert.equal(hand.turn, -1);
    assert.equal(hand.board.length, 5);
    assert.deepEqual(
      hand.logs.slice(1, 3).map((x) => x.b),
      [Math.min(stacks[0], 10), Math.min(stacks[1], 20)],
    );
    assert.equal(hand.p[0].money + hand.p[1].money, stacks[0] + stacks[1]);
    assert(hand.p.every((p) => p.money >= 0));
  }
  let hand = start(1, headsUp, false, [100, 16]);
  assert.equal(hand.high, 16);
  hand = act(hand, 16);
  assert.ok(hand.result);
  let g = start(1, [1, 1, null, null, null], false, [50, 120, 300]);
  const fixed = ["As Ah", "Ks Kh", "Qs Qh"];
  fixed.forEach((cards, i) => (g.p[i].cards = cards.split(" ")));
  g.deck = "2c 4d 6s 8h 9s".split(" ");
  for (const target of [50, 120, 120]) g = act(g, target);
  assert.deepEqual(
    g.p.slice(0, 3).map((p) => p.money),
    [150, 140, 180],
  );
  assert.equal(g.net, 100);
});

test("REQ-033 三档普通手：单挑与多人局按档扣盲，翻牌后每轮重置最小下注", () => {
  for (const bigBlind of [20, 100, 200]) {
    for (const seats of [[null, null, 1, null, null], [1, 2, 1, 0, 1]]) {
      const headsUp = seats[0] == null;
      let g = start(1, seats, false, undefined, undefined, bigBlind);
      assert.deepEqual([g.sb, g.bb, g.turn], headsUp ? [0, 3, 0] : [1, 2, 3]);
      assert.equal(g.p[g.sb].money, 2000 - bigBlind / 2);
      assert.equal(g.p[g.bb].money, 2000 - bigBlind);
      assert.equal(pot(g), 1.5 * bigBlind);
      assert.equal(g.high, bigBlind);
      assert.equal(g.high + g.min, 2 * bigBlind);
      while (!g.result) {
        if (g.street > 0) assert.deepEqual([g.high, g.min], [0, bigBlind]);
        g = act(g, g.high);
      }
      assert.equal(pot(g), bigBlind * (headsUp ? 2 : 6));
      assert.equal(g.p.reduce((n, p) => n + p.money, 0), 12000);
    }
  }
});

test("REQ-033 三档短盲、短额全下、分层底池及总余额", () => {
  for (const b of [20, 100, 200]) {
    const headsUp = [1, null, null, null, null];
    for (const stacks of [[b / 2 - 1, 2000], [2000, b / 2 - 1], [b / 2 - 1, b - 1]]) {
      const hand = start(1, headsUp, false, stacks, undefined, b);
      assert.ok(hand.result);
      assert.deepEqual(hand.logs.slice(1, 3).map(l => l.b),
        [Math.min(stacks[0], b / 2), Math.min(stacks[1], b)]);
      assert.equal(hand.p[0].money + hand.p[1].money, stacks[0] + stacks[1]);
    }
    const stacks = [b - 1, 2 * b, 4 * b];
    let game = start(1, [1, 1, null, null, null], false, stacks, undefined, b);
    game.payouts = [];
    for (const amount of [b, 2 * b, 2 * b]) game = act(game, amount);
    assert.ok(game.result);
    assert.deepEqual(game.p.slice(0, 3).map(p => p.total), [b - 1, 2 * b, 2 * b]);
    assert.equal(game.payouts.length, 2);
    assert.deepEqual(game.payouts.map(layer => Object.values(layer.credits).reduce((a,v) => a + v, 0)),
      [3 * (b - 1), 2 * (b + 1)]);
    assert.equal(game.p.slice(0, 3).reduce((n,p) => n + p.money, 0), 7 * b - 1);
  }
});
