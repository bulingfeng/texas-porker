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
