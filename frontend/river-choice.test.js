import test from "node:test";
import assert from "node:assert/strict";
import { riverChoices } from "./river-choice.js";
import { guidedHand } from "./course-content.js";
import { pot } from "./game.js";

test("河牌双过后比较过牌和下注，按真实行动结算三组净额", () => {
  const choices = riverChoices();
  assert.deepEqual(
    choices.map(({ check, bet }) => [check.net, bet.net]),
    [
      [120, 180],
      [120, 120],
      [-60, -120],
    ],
  );
  for (const [i, { check, bet }] of choices.entries()) {
    assert.equal(check.show, true);
    assert.equal(pot(check), 180);
    assert.equal(check.logs.at(-2).a, "过牌");
    assert.equal(bet.show, i !== 1);
    assert.equal(pot(bet), i === 1 ? 240 : 300);
    assert.deepEqual(
      bet.logs.slice(-4, -1).map((l) => [l.i, l.a]),
      [
        [0, "下注"],
        [1, i === 1 ? "弃牌" : "跟注"],
        [2, "弃牌"],
      ],
    );
    for (const g of [check, bet]) {
      assert.equal(g.turn, -1);
      assert.ok(g.result);
      assert.deepEqual(g.p[1].cards, i === 2 ? ["8c", "8h"] : ["Kd", "Qc"]);
      assert.equal(
        new Set([...g.board, ...g.p.flatMap((p) => p.cards)]).size,
        11,
      );
      assert.equal(
        g.p.slice(0, 3).reduce((n, p) => n + p.money, 0),
        6000,
      );
    }
  }
});

test("各分支的牌面和记录与教学原局独立", () => {
  const original = guidedHand();
  const choices = riverChoices();
  choices[0].check.p[1].cards.length = 0;
  choices[0].check.logs.length = 0;
  assert.deepEqual(choices[0].bet.p[1].cards, ["Kd", "Qc"]);
  assert.ok(choices[1].check.logs.length);
  assert.deepEqual(guidedHand(), original);
});
