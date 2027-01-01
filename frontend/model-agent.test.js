import test from "node:test";
import assert from "node:assert/strict";
import { createAgent, modelEndpoint } from "./model-agent.js";

const accounts = {
  model: () => ({ url: "https://api.deepseek.com", model: "sample", key: "mock-token" }),
};
function view() {
  return {
    seat: 1, level: 1, cards: ["Ks", "2d"], board: [],
    dealer: 0, sb: 0, bb: 1, smallBlind: 10, bigBlind: 20, street: 0, pot: 40,
    players: Array.from({ length: 2 }, () => ({ money: 1980, bet: 20, total: 20, out: false })),
    history: [{ r: 0 }, { i: 0, a: "小盲", b: 10 }, { i: 1, a: "大盲", b: 20 }, { i: 0, a: "跟注", b: 10 }],
    legal: { call: 20, minRaise: 40, max: 2000 },
  };
}
const reply = (result, extra = {}) => Response.json({
  choices: [{ message: { content: JSON.stringify(result), ...extra }, finish_reason: "stop" }],
});
const good = { equity: 0.4, action: 20 };
const generic = { message: "模型决策不可用" };

test("AC-01/02/03 every request is stateless and limited to the seat view", async () => {
  const sent = [];
  const decide = createAgent(accounts, { transport: (url, init) => {
    assert.equal(url.href, "https://api.deepseek.com/chat/completions");
    assert.equal(init.headers.Authorization, "Bearer mock-token");
    assert.equal(init.redirect, "error");
    sent.push(init.body);
    return reply(good);
  }});
  const dirty = { ...view(), demo: true, seed: 123, deck: ["As"], reasoning: "private" };
  dirty.history[0].cards = ["Qh"];
  dirty.players[0].cards = ["3c", "4s"];
  dirty.players[0].name = "not a public instruction";
  dirty.legal.tools = ["read"];
  assert.deepEqual(await decide(dirty), good);
  await decide(view());
  await decide({ ...view(), cards: ["3c", "4s"] });
  assert.equal(sent.length, 3);
  assert.equal(sent[0], sent[1]);
  assert.ok(!sent[2].includes("Ks"));
  for (const body of sent) {
    const json = JSON.parse(body);
    assert.equal(json.tools, undefined);
    assert.deepEqual(json.messages.map(m => m.role), ["system", "user"]);
    assert.ok(!body.includes("mock-token"));
  }
  assert.deepEqual(JSON.parse(JSON.parse(sent[0]).messages[1].content), view());
});

test("AC-04 reject malformed, oversized, unauthorized or duplicate model results", async () => {
  const cases = [
    () => new Response("mock-token", { status: 500 }),
    () => new Response(" ".repeat(33000)),
    () => Response.redirect("https://example.org"),
    () => Response.json({ choices: [{}, {}] }),
    () => reply(good, { tool_calls: [{ name: "secret" }] }),
    () => { throw Error("private: mock-token"); },
    ...[{}, { ...good, equity: 1.1 }, { ...good, equity: "0.3" }, { ...good, secret: true },
      ...[-2, 0, 21, 2001, 40.5, "40"].map(action => ({ ...good, action }))].map(item => () => reply(item)),
  ];
  for (const transport of cases) await assert.rejects(createAgent(accounts, { transport })(view()), generic);
  for (const action of [-1, 20, 40, 2000]) {
    const decide = createAgent(accounts, { transport: () => reply({ ...good, action }) });
    assert.equal((await decide(view())).action, action);
  }
  const noRaise = view();
  noRaise.legal.minRaise = null;
  await assert.rejects(createAgent(accounts, { transport: () => reply({ ...good, action: 40 }) })(noRaise), generic);
});

test("AC-04 deadline and cancellation are effective even for an unresponsive provider", async () => {
  let pending;
  const transport = (_, { signal }) => {
    pending = signal;
    return new Promise(() => {});
  };
  await assert.rejects(createAgent(accounts, { transport, timeoutMs: 10 })(view()), generic);
  assert.ok(pending.aborted);
  const control = new AbortController();
  const decision = createAgent(accounts, { transport })(view(), control.signal);
  control.abort();
  await assert.rejects(decision, generic);
  assert.ok(pending.aborted);
});

test("model endpoints require HTTPS and an exact permitted host", t => {
  const old = process.env.MODEL_ALLOWED_HOSTS;
  t.after(() => {
    if (old === undefined) delete process.env.MODEL_ALLOWED_HOSTS;
    else process.env.MODEL_ALLOWED_HOSTS = old;
  });
  process.env.MODEL_ALLOWED_HOSTS = "test.example.org,127.0.0.1";
  for (const invalid of [
    "http://api.deepseek.com", "https://api.deepseek.com:8888",
    "https://api.deepseek.com.invalid", "https://user@api.deepseek.com",
    "https://api.deepseek.com/?key=123", "https://api.deepseek.com/files",
    "https://127.0.0.1", "https://[::1]", "https://localhost",
  ]) assert.throws(() => modelEndpoint(invalid));
  assert.equal(modelEndpoint("https://api.openai.com").pathname, "/v1/chat/completions");
  assert.equal(modelEndpoint("https://test.example.org/model/v1/").pathname, "/model/v1/chat/completions");
});

test("AC-03/05 demo and regular hands with different hidden cards give identical request bodies", async () => {
  const { start, act } = await import("./game.js");
  const { perspective } = await import("./training.js");
  for (const demo of [false, true]) {
    const initial = start(1, [1, 1, 1, 1, 1], demo);
    const hand = initial.turn === 0 ? act(initial, initial.high) : initial;
    assert.notEqual(hand.turn, 0);
    const other = structuredClone(hand);
    other.deck.reverse();
    other.p[0].cards = other.deck.splice(0, 2, ...other.p[0].cards);
    other.seed = 777;
    const bodies = [];
    const decide = createAgent(accounts, { transport: (_, init) => {
      bodies.push(init.body);
      return reply({ action: -1, equity: 0.1 });
    }});
    await decide(perspective(hand));
    await decide(perspective(other));
    assert.equal(bodies[0], bodies[1]);
    const data = JSON.parse(JSON.parse(bodies[0]).messages[1].content);
    assert.deepEqual(data.cards, hand.p[hand.turn].cards);
    assert.deepEqual(data.board, hand.board);
    assert.ok(!("demo" in data || "deck" in data || "seed" in data));
  }
});
