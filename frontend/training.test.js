import test from "node:test";
import assert from "node:assert/strict";
import { start, act } from "./game.js";
import { perspective, createTraining } from "./training.js";
import { createAgent } from "./model-agent.js";

const open = { cmd: "start", seats: [0, 1, 2, 1, 0], id: 1, demo: false };
const step = (g, action) => ({ cmd: "move", revision: g.revision, action });
const model = () => ({ url: "https://api.deepseek.com", model: "test", key: "synthetic" });

for (const bigBlind of [20, 100, 200]) for (const demo of [true, false]) {
  test(`only public actions and own cards affect model requests, demo=${demo}, BB=${bigBlind}`, async () => {
    const sent = [];
    const decide = createAgent({ model }, {
      transport: async (_, {body}) => {
        sent.push(body);
        return Response.json({choices:[{message:{content:'{"action":-1,"equity":0.1}'}}]});
      },
    });
    let g = start(1, open.seats, demo, undefined, undefined, bigBlind);
    if (demo) g = act(g, g.high);
    assert.ok(g.turn > 0);
    const other = structuredClone(g);
    for (const [i, p] of other.p.entries()) {
      if (i !== g.turn) {
        other.deck.push(...p.cards);
        p.cards = other.deck.splice(0, 2);
      }
    }
    other.deck.reverse();
    other.seed = "changed";
    other.logs[0].private = "hidden";
    await decide(perspective(g));
    await decide(perspective(other));
    assert.equal(sent.length, 2);
    assert.equal(sent[0], sent[1]);
    const messages = JSON.parse(sent[0]).messages;
    assert.equal(messages.length, 2);
    const view = JSON.parse(messages[1].content);
    assert.deepEqual([view.sb, view.bb, view.smallBlind, view.bigBlind], [g.sb, g.bb, bigBlind / 2, bigBlind]);
    assert.equal(view.legal.call, demo ? 4 * bigBlind : bigBlind);
    assert.ok(!messages[0].content.includes("10/20"));
    assert.deepEqual(view.cards, g.p[g.turn].cards);
    assert.deepEqual(view.board, g.board);
    assert.ok(view.players.every(x => !("cards" in x)));
    for (const c of [...g.deck, ...g.p.filter((_,i)=>i!==g.turn).flatMap(p=>p.cards)])
      assert.ok(!messages[1].content.includes(c));
  });
}

test("each seat acts independently, player sees only public showdown", async () => {
  const calls = [];
  const { play } = createTraining(async view => {
    calls.push(view);
    return { action: view.legal.call };
  });
  let g = await play("a", open);
  while (!g.result) {
    assert.equal(g.deck, undefined);
    assert.ok(g.p.slice(1).every(x => !x.cards.length));
    const before = calls.length;
    const seat = g.turn;
    g = await play("a", step(g, seat === 0 ? -1 : undefined));
    assert.equal(calls.length, before + Number(seat !== 0));
    if (seat) assert.equal(calls.at(-1).seat, seat);
  }
  assert.equal(new Set(calls.map(v => v.seat)).size, 5);
  for (const view of calls) assert.deepEqual(view.cards, g.p[view.seat].cards);
  assert.equal(g.board.length, 5);
  assert.equal(g.fallback, false);
});

test("stale, overlapping, invalid and late moves cannot act twice", async () => {
  let release;
  const { play, close } = createTraining(() => new Promise(resolve => { release = resolve; }));
  const first = await play("a", open);
  assert.equal(await play("a", step(first, 20)), undefined);
  const moving = play("a", step(first));
  assert.deepEqual(await play("a", step(first)), first);
  release({action: 21});
  const next = await moving;
  assert.ok(next.fallback);
  assert.equal(next.p[first.turn].last, "弃牌");
  assert.deepEqual(await play("a", step(first)), next);
  const stale = play("a", step(next));
  const current = await play("a", {...open, demo:true});
  release({action: 20});
  assert.equal(await stale, undefined);
  assert.equal(await play("a", step(current, 81)), undefined);
  assert.deepEqual(await play("a", step(next)), current);
  close("a");
  assert.equal(await play("a", step(current, 80)), undefined);
});

test("model failure checks when free and never reveals diagnostics", async () => {
  const { play } = createTraining(async () => { throw Error("sensitive"); });
  const g = await play("a", {...open, seats:[1,null,null,null,null]});
  const next = await play("a", step(g, 20));
  const checked = await play("a", step(next));
  assert.ok(checked.fallback);
  assert.equal(checked.logs.at(-2).a, "过牌");
  assert.ok(!JSON.stringify(checked).includes("sensitive"));
});

test("REQ-033 训练示例缩放、快速结算、下一手继承和重开恢复默认", async () => {
  for (const bigBlind of [20, 100, 200]) {
    const calls = [];
    const { play } = createTraining(async view => {
      calls.push(view);
      return { action: view.legal.call };
    });
    let g = await play("player", { ...open, demo: true, bigBlind });
    assert.equal(g.bigBlind, bigBlind);
    assert.deepEqual(g.logs.filter(l => l.b).map(l => l.b),
      [0.5, 1, 3, 3, 2.5, 2, 4].map(k => k * bigBlind));
    assert.deepEqual([g.high, g.min], [4 * bigBlind, 4 * bigBlind]);
    assert.equal(g.p.reduce((v,p) => v + p.total, 0), 16 * bigBlind);
    assert.equal(g.p[0].money, 2000 - 3 * bigBlind);
    while (!g.result) g = await play("player", step(g, g.turn ? undefined : g.high));
    assert.equal(g.p.reduce((v,p) => v + p.money, 0), 12000);
    assert.equal(g.fallback, false);
    assert.equal(calls[0].legal.call, 4 * bigBlind);
    assert.equal(calls[0].legal.minRaise, Math.min(8 * bigBlind, 2000 - 3 * bigBlind));
    for (const call of calls) {
      assert.deepEqual([call.smallBlind, call.bigBlind], [bigBlind / 2, bigBlind]);
      assert.ok(!("deck" in call || "demo" in call));
      assert.ok(call.players.every(p => !("cards" in p)));
    }
    const next = await play("player", { ...open, id: 2 });
    assert.equal(next.bigBlind, bigBlind);
    assert.equal(next.high, bigBlind);
    const restart = await play("player", { ...open, demo: true });
    assert.equal(restart.bigBlind, 20);
  }
});

test("REQ-033 非法训练配置不抢占在途模型决策或重置牌局", async () => {
  let release;
  const { play } = createTraining(() => new Promise(resolve => { release = resolve; }));
  const initial = await play("p", { ...open, demo: true, bigBlind: 100 });
  const hand = await play("p", step(initial, 400));
  const pending = play("p", step(hand));
  for (const bigBlind of [0, 50, "20", -1, true, null, [200], 100.1]) {
    assert.equal(await play("p", { ...open, demo: true, bigBlind }), undefined);
  }
  assert.equal(await play("p", { ...open, demo: true, bigBlind: 100, smallBlind: 10 }), undefined);
  assert.equal(await play("p", { ...open, bigBlind: 200 }), undefined);
  assert.equal(await play("p", { ...step(hand), bigBlind: 200 }), undefined);
  assert.deepEqual(await play("p", step(hand)), hand);
  release({ action: 400 });
  const next = await pending;
  assert.equal(next.bigBlind, 100);
  assert.equal(next.logs.length, hand.logs.length + 1);
});
