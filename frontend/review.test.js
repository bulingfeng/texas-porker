import test from "node:test";
import assert from "node:assert/strict";
import { start, act } from "./game.js";
import { decisions, analyze, handDay } from "./review.js";
test("review reconstructs the flop without forced actions or hidden cards", () => {
  const h = act(start(1, undefined, true), 80);
  const choices = decisions(h);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].pool, 320);
  assert.equal(choices[0].due, 80);
  assert.equal(choices[0].active, 4);
  const before = analyze(h, 50);
  h.p[1].cards = ["Js", "2s"];
  h.deck = [];
  assert.deepEqual(analyze(h, 50), before);
  assert.match(before.notes[0].math, /20.0%/);
});
test("calendar accepts older localized timestamps and local midnight", () => {
  assert.equal(handDay({ time: "2026/1/5 09:12:32" }), "2026-01-05");
  assert.equal(handDay({ endedAt: +new Date(2026, 1, 2) }), "2026-02-02");
});
