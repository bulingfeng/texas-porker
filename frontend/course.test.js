import test from "node:test";
import assert from "node:assert/strict";
import {
  cases,
  examples,
  guidedHand,
  lessons,
  readProgress,
  script,
} from "./course-content.js";
import { labels, pot, type } from "./game.js";

test("教学示例用实际行动顺序、投入和分池结算", () => {
  const frames = guidedHand();
  assert.deepEqual(
    frames.slice(0, -1).map((g) => g.turn),
    script.map(([i]) => i),
  );
  assert.deepEqual(frames.slice(0, 4).map(pot), [30, 50, 60, 60]);
  assert.deepEqual(
    frames.map((g) => g.board.length),
    [0, 0, 0, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5, 5, 5, 5],
  );
  for (const g of frames) {
    const points = g.p.slice(0, 3).reduce((sum, p) => sum + p.money, 0);
    assert.equal(points + (g.result ? 0 : pot(g)), 6000);
  }
  const last = frames.at(-1);
  assert.equal(pot(last), 300);
  assert.deepEqual(
    last.p.slice(0, 3).map((p) => p.money),
    [2180, 1880, 1940],
  );
  assert.equal(last.net, 180);
  assert.deepEqual(
    cases.map(([, start, paid, , won]) => start - paid + won),
    [2180, 1990, 2030, 300, 1880],
  );
});
test("九种牌型与游戏一致，损坏或陌生的进度无法跳过课程", () => {
  assert.equal(examples.length, 9);
  examples.forEach(([label, cards], i) => {
    assert.equal(labels[type(cards.split(" "))], label);
    assert.equal(labels[8 - i], label);
  });
  const ids = lessons.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const l of lessons) assert.ok(l.options[l.answer]);
  for (const raw of ["{", null, "[0,1]", '{"passed":4}'])
    assert.deepEqual(readProgress(raw, ids), { current: "blind", passed: [] });
  assert.deepEqual(
    readProgress(
      '{"current":"session","passed":["blind","unknown","blind"]}',
      ids,
    ),
    { passed: ["blind"], current: "session" },
  );
});

test("新增过牌课不覆盖旧版学习进度", () => {
  const ids = lessons.map((l) => l.id);
  const passed = ids.filter((id) => id !== "check-or-bet");
  const saved = { current: "ranks", passed };
  assert.equal(ids[4], "check-or-bet");
  assert.deepEqual(readProgress(JSON.stringify(saved), ids), saved);
});
