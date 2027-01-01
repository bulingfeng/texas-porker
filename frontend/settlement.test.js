import test from "node:test";
import assert from "node:assert/strict";
import { start, act, pot } from "./game.js";
import { settlement, settlementSteps, positions } from "./settlement.js";
import { createTraining } from "./training.js";

test("training positions rotate, including the heads-up combined button", () => {
  const seats = [null, null, 1, null, null];
  for (const id of [1, 2]) {
    const g = start(id, seats);
    assert.deepEqual(positions(g, id === 1 ? 0 : 3), ["D 庄家", "小盲 10"]);
    assert.deepEqual(positions(g, id === 1 ? 3 : 0), ["大盲 20"]);
    assert.deepEqual(positions(g, 1), []);
  }
  const demo = start(1, undefined, true);
  assert.ok(demo.p[4].out);
  assert.deepEqual(positions(demo, 4), ["D 庄家"]);
});

test("all in runout, main pot, side pot and uncalled chips follow the actual transfers", () => {
  let g = start(1, [1, 1, null, null, null], false, [50, 120, 300]);
  g.payouts = [];
  ["As Ah", "Ks Kh", "Qs Qh"].forEach((s,i) => g.p[i].cards = s.split(" "));
  g.deck = "2c 4d 6s 8h 9s".split(" ");
  for (const action of [50, 120, 300]) g = act(g, action);
  const before = structuredClone(g);
  assert.deepEqual(settlementSteps(0,g).map(x => x.title),
    ["翻牌", "转牌", "河牌", "摊牌比大小", "分配底池"]);
  const {seats, pots} = settlement(g);
  assert.deepEqual(pots.map(x=>x.title), ["主池", "边池 1", "退回未跟注额"]);
  assert.deepEqual(seats.map(x=>x.award), [150,140,0,0,0,0]);
  assert.equal(seats[2].refund,180);
  assert.equal(g.net,100);
  assert.deepEqual(g,before);
});

test("split pots display exact shares separately from net", () => {
  let g = start(1, [1,null,null,null,null]);
  g.payouts = [];
  g.deck = "As Ks Qs Js Ts".split(" ");
  g.p[0].cards = ["2d","3d"];
  g.p[1].cards = ["4d","5d"];
  g = act(act(g, 2000),2000);
  assert.deepEqual(settlement(g).pots[0].shares, [{seat:0,amount:2000},{seat:1,amount:2000}]);
  assert.equal(g.net,0);
  assert.equal(settlement(g).seats[0].hand,"同花顺");
});

test("uncontested pot never reveals opponent cards or assigns a made hand", async () => {
  const {play} = createTraining(async () => ({action:-1}));
  let g = await play("a",{cmd:"start",seats:[1,null,null,null,null],demo:false,id:1});
  g = await play("a",{cmd:"move",revision:g.revision,action:-1});
  assert.equal(g.p[1].cards.length,0);
  assert.equal(g.board.length,0);
  assert.deepEqual(settlementSteps(0,g).map(x=>x.title),["其余玩家弃牌","分配底池"]);
  const {seats} = settlement(g);
  assert.equal(seats[1].hand,"");
  assert.equal(seats[1].refund,10);
  assert.equal(seats[1].award,20);
  assert.equal(pot(g),30);
  assert.equal(g.net,-10);
});
