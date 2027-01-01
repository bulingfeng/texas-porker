import test from "node:test";
import assert from "node:assert/strict";
import { soundEvents, createTableAudio } from "./useTableSound.js";

function first() {
  return {
    id: 1, revision: "demo", turn: 0,
    logs: [{r:0}, {i:1, a:"小盲", b:10}, {r:1}, {i:5, a:"下注", b:80}],
  };
}
function next(game, turn, ...logs) {
  return { ...game, revision: game.revision + "x", turn, logs: game.logs.concat(logs) };
}

test("training only: deal and hero turn once, no replay of demo actions or re-renders", () => {
  const cursor = {};
  const g = first();
  assert.deepEqual(soundEvents(cursor, {...g, revision:null}), []);
  assert.deepEqual(soundEvents(cursor, {...g, online:true}), []);
  assert.deepEqual(soundEvents(cursor, g), ["deal", "turn"]);
  assert.deepEqual(soundEvents(cursor, structuredClone(g)), []);
  const call = next(g, 2, {i:0, a:"跟注", b:80});
  assert.deepEqual(soundEvents(cursor, call), ["chips"]);
  const raise = next(call, 0, {i:2, a:"加注", b:160});
  assert.deepEqual(soundEvents(cursor, raise), ["chips", "turn"]);
  assert.deepEqual(soundEvents(cursor, call), []);
  const street = next(raise, 2, {i:0, a:"跟注", b:80}, {r:2});
  assert.deepEqual(soundEvents(cursor, street), ["chips", "deal"]);
  const end = {...next(street, -1, {i:2,a:"弃牌"}, {r:4}), result:"winner"};
  assert.deepEqual(soundEvents(cursor, end, false, false), []);
  assert.deepEqual(soundEvents(cursor, end, false, true), ["payout"]);
  assert.deepEqual(soundEvents(cursor, end, false, true), []);
  assert.deepEqual(soundEvents(cursor, {...first(), id:2}), ["deal", "turn"]);
});

test("fast completion and skipped reveal produce just one payout", () => {
  for (const fast of [false, true]) {
    const cursor = {};
    const game = first();
    soundEvents(cursor, game, false, false);
    const move = next(game, 3, {i:2, b:50});
    assert.deepEqual(soundEvents(cursor, move, true, false), []);
    const end = { ...next(move, -1, {i:3,b:50}, {r:2}, {r:3}, {r:4}), result:"winner" };
    assert.deepEqual(soundEvents(cursor, end, fast, false), []);
    assert.deepEqual(soundEvents(cursor, end, fast, true), ["payout"]);
    assert.deepEqual(soundEvents(cursor, end, false, true), []);
  }
});

test("one stoppable mono buffer per batch; stop, close and blocked playback are safe", async t => {
  const saved = globalThis.AudioContext;
  t.after(() => {
    if (saved) globalThis.AudioContext = saved;
    else delete globalThis.AudioContext;
  });
  const sources = [];
  let closed = 0;
  let blocked;
  const audio = createTableAudio(value => { blocked = value; });
  globalThis.AudioContext = class {
    state = "running";
    sampleRate = 44100;
    createBuffer(channels, length) {
      assert.equal(channels, 1);
      const data = new Float32Array(length);
      return {getChannelData: () => data};
    }
    createBufferSource() {
      return {
        connect() {}, start() { sources.push(this); },
        stop() { this.stopped = true; }, disconnect() { this.disconnected = true; },
      };
    }
    async close() { closed++; }
  };
  audio.unlock();
  assert.equal(blocked, false);
  for (const event of ["deal","turn","chips","payout"]) {
    audio.play([event]);
    const data = sources.at(-1).buffer.getChannelData(0);
    assert.ok(data.some(x => Math.abs(x) > 0.01));
    assert.ok(data.every(x => Math.abs(x) < 1));
  }
  audio.play(["chips","deal","turn"]);
  assert.equal(sources.length, 5);
  audio.stop();
  assert.ok(sources.every(s => s.stopped && s.disconnected));
  audio.close();
  assert.equal(closed, 1);
  globalThis.AudioContext = class {
    state = "suspended";
    async resume() { throw Error("not allowed"); }
    async close() {}
  };
  audio.unlock();
  await Promise.resolve();
  assert.equal(blocked, true);
  audio.play(["chips"]);
  assert.equal(sources.length, 5);
  audio.close();
  globalThis.AudioContext = class { constructor() { throw Error("unavailable"); } };
  audio.unlock();
  assert.equal(blocked, true);
});
