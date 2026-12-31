import { test } from "node:test";
import assert from "node:assert/strict";
import { createRooms } from "./rooms.js";
function client(connect) {
  const c = connect((view) => (c.view = structuredClone(view)));
  c.send = (cmd, extra = {}) => c.receive({ cmd, ...extra });
  c.move = (amount) =>
    c.send("move", {
      amount,
      hand: c.view.game.id,
      step: c.view.game.logs.length,
    });
  return c;
}
test("joining automatically resumes, disables pausing and keeps late players out until next deal", () => {
  const connect = createRooms("http://localhost:5180");
  const a = client(connect),
    b = client(connect);
  a.send("create", { level: 1 });
  a.send("start");
  a.send("pause");
  assert.equal(a.view.paused, true);
  b.send("join", { code: a.view.code });
  assert.equal(a.view.paused, false);
  assert.equal(b.view.game, null);
  assert.throws(() => a.send("pause"), /多人/);
  assert.throws(() => b.send("pause"), /多人/);
  b.leave();
  a.send("pause");
  assert.equal(a.view.paused, true);
  a.leave();
});
test("two humans play a complete hand, cards stay private and ownership transfers", () => {
  const connect = createRooms("http://localhost:5180");
  const a = client(connect),
    b = client(connect);
  a.send("create");
  assert.throws(() => a.send("start"));
  b.send("join", { code: a.view.code });
  a.send("start");
  assert.equal(a.view.game.p[1].cards.length, 0);
  assert.equal(b.view.game.p[0].cards.length, 2);
  assert.equal(b.view.game.p[5].cards.length, 0);
  assert.equal(b.view.game.deck, undefined);
  assert.throws(() => b.move(20));
  assert.throws(() => a.move(21));
  for (let i = 0; i < 8; i++) {
    const c = a.view.game.turn === 0 ? a : b;
    c.move(c.view.game.high);
  }
  assert.ok(a.view.game.result);
  assert.equal(a.view.game.net + b.view.game.net, 0);
  assert.equal(b.view.game.p[5].cards.length, 2);
  a.leave();
  assert.equal(b.view.host, true);
  b.leave();
});
