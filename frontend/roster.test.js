import test from "node:test";
import assert from "node:assert/strict";
import { roster } from "./roster.js";
import { start, act } from "./game.js";
import { createRooms } from "./rooms.js";

const profile = { name: "Alice", avatar: 2 };
test("AC-01 training seats show one human and five bots without changing game", () => {
  const game = start(1, undefined, true);
  const original = structuredClone(game);
  const { seated, humans, bots } = roster(game, null, profile);
  assert.deepEqual([seated.length, humans, bots], [6, 1, 5]);
  assert.equal(seated.filter((p) => p.me).length, 1);
  assert.deepEqual(seated[0], {
    ...profile,
    i: 0,
    human: true,
    me: true,
    identity: "真人",
  });
  assert.ok(
    seated
      .slice(1)
      .every((p) => p.identity === "人机 · 中等" && !("cards" in p)),
  );
  assert.deepEqual(game, original);
});
test("AC-02 levels, empty seats and folds", () => {
  const game = start(1, [0, null, 1, null, 2]);
  const initial = roster(game, null, profile);
  assert.deepEqual(
    initial.seated.map((p) => p.identity),
    ["真人", "人机 · 简单", "人机 · 中等", "人机 · 困难"],
  );
  assert.deepEqual(roster(act(game, -1), null, profile), initial);
});
function table(t, level) {
  const connect = createRooms("http://localhost");
  function add(name, code) {
    const c = connect((v) => (c.view = structuredClone(v)));
    t.after(() => c.leave());
    c.receive({
      cmd: code ? "join" : "create",
      code,
      profile: { name },
      level,
    });
    c.list = () => roster(c.view.game, c.view, profile);
    return c;
  }
  const a = add("A");
  const b = add("B", a.view.code);
  a.receive({ cmd: "start", version: a.view.version });
  return { a, b, join: () => add("C", a.view.code) };
}
for (const level of [null, 0])
  test("AC-03 rotated room snapshots, fill " + level, (t) => {
    const { a, b } = table(t, level);
    for (const [viewer, name] of [
      [a, "A"],
      [b, "B"],
    ]) {
      const { seated, humans, bots } = viewer.list();
      assert.deepEqual([humans, bots], [2, level === null ? 0 : 4]);
      assert.deepEqual(
        seated.filter((p) => p.me).map((p) => p.name),
        [name],
      );
      assert.deepEqual(
        seated
          .filter((p) => p.identity === "真人")
          .map((p) => p.name)
          .sort(),
        ["A", "B"],
      );
    }
  });
test("AC-04 / AC-05 a leaver becomes a bot, the waiting player sits next hand", (t) => {
  const { a, b, join } = table(t, null);
  const c = join();
  assert.deepEqual(
    a.list().waiting.map((p) => p.name),
    ["C"],
  );
  assert.equal(a.list().humans, 2);
  assert.equal(a.list().seated.length, 2);
  b.leave();
  const list = a.list();
  assert.deepEqual([list.humans, list.bots, list.seated.length], [1, 1, 2]);
  assert.equal(list.seated[1].identity, "人机 · 托管");
  assert.equal(list.seated[1].name, "B");
  a.receive({
    cmd: "move",
    amount: -1,
    hand: a.view.game.id,
    step: a.view.game.logs.length,
  });
  a.receive({ cmd: "start", version: a.view.version });
  for (const viewer of [a, c]) {
    const next = viewer.list();
    assert.deepEqual(next.waiting, []);
    assert.deepEqual(next.seated.map((p) => p.name).sort(), ["A", "C"]);
    assert.deepEqual([next.humans, next.bots], [2, 0]);
  }
});

test("REQ-008 AC-06 both existing and incoming players see the transferred seat", t => {
  const { a, b, join } = table(t, 0);
  const c = join();
  for (const viewer of [a, b, c]) {
    const { seated, humans, bots, waiting } = viewer.list();
    assert.deepEqual([humans, bots], [3, 3]);
    assert.deepEqual(waiting, []);
    assert.deepEqual(seated.filter(p => p.human).map(p => p.name).sort(), ["A", "B", "C"]);
    assert.equal(seated.find(p => p.name === "C").me, viewer === c);
  }
});
