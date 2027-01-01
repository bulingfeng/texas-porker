import test from "node:test";
import assert from "node:assert/strict";
import { planDeal } from "./deal-plan.js";

const hand = Object.freeze({
  table: "training", id: 4, sb: 4,
  seats: Object.freeze([0, 2, 4, 5]), board: 0,
  demo: false, finished: false, skip: false,
});
const rounds = order => [0, 1].flatMap(index => order.map(seat => ({ seat, index })));
const publicCards = (...indexes) => indexes.map(index => ({ seat: -1, index }));

test("两轮顺时针跨空座，参局者顺序不依赖输入数组，不改状态", () => {
  assert.deepEqual(planDeal(null, hand), rounds([4, 5, 0, 2]));
  const full = { ...hand, id: 5, sb: 5, seats: [4, 2, 0, 1, 3, 5] };
  assert.deepEqual(planDeal(hand, full), rounds([5, 0, 1, 2, 3, 4]));
  assert.deepEqual(planDeal(hand, { ...hand, table: "friends" }), rounds([4, 5, 0, 2]));
  assert.deepEqual(planDeal(null, { ...hand, seats: [4] }), []);
});

test("单挑按钮兼小盲，非庄位先收牌，双方旋转视角顺序一致", () => {
  for (const sb of [0, 5]) {
    const bb = 5 - sb;
    assert.deepEqual(planDeal(null, { ...hand, sb, seats: [0, 5] }), rounds([bb, sb]));
  }
});

test("公共牌按 3、1、1 到达，座位更新、重复快照、提前弃牌不发新牌", () => {
  const flop = { ...hand, board: 3 };
  const turn = { ...hand, board: 4 };
  const river = { ...hand, board: 5 };
  assert.deepEqual(planDeal(hand, flop), publicCards(0, 1, 2));
  assert.deepEqual(planDeal(flop, turn), publicCards(3));
  assert.deepEqual(planDeal(turn, river), publicCards(4));
  assert.deepEqual(planDeal(hand, { ...hand, seats: [4, 5] }), []);
  assert.deepEqual(planDeal(flop, { ...flop }), []);
  assert.deepEqual(planDeal(turn, flop), []);
  for (const stage of [hand, flop, turn, river])
    assert.deepEqual(planDeal(stage, { ...stage, finished: true }), []);
});

test("直接进入示例或已有牌面不补演，随后新增公共牌仍发出", () => {
  const demo = { ...hand, demo: true, board: 3 };
  assert.deepEqual(planDeal(null, demo), []);
  assert.deepEqual(planDeal(null, { ...hand, demo: true }), []);
  assert.deepEqual(planDeal(null, { ...hand, finished: true }), []);
  assert.deepEqual(planDeal(hand, { ...hand, id: 5, board: 3 }), []);
  assert.deepEqual(planDeal(demo, { ...demo, board: 4 }), publicCards(3));
});

test("全下仅按显示进度补发，快进和减少动态时不补演", () => {
  const end = { ...hand, board: 5, finished: true };
  const flop = { ...end, board: 3 };
  assert.deepEqual(planDeal(hand, end), publicCards(0, 1, 2, 3, 4));
  assert.deepEqual(planDeal(hand, flop), publicCards(0, 1, 2));
  assert.deepEqual(planDeal(flop, end), publicCards(3, 4));
  assert.deepEqual(planDeal(null, { ...hand, skip: true }), []);
  assert.deepEqual(planDeal(hand, { ...end, skip: true }), []);
  assert.deepEqual(planDeal({ ...end, skip: true }, end), []);
  assert.deepEqual(planDeal(end, null), []);
});

test("发牌计划只有座位和索引，不访问暗牌或牌堆", () => {
  const restricted = {
    ...hand,
    get cards() { throw Error("禁止读取暗牌"); },
    get deck() { throw Error("禁止读取牌堆"); },
  };
  assert.deepEqual(planDeal(null, restricted), rounds([4, 5, 0, 2]));
  assert.deepEqual(planDeal(restricted, { ...hand, board: 3 }), publicCards(0, 1, 2));
});
