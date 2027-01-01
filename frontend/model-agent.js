import { bigBlindOptions } from "./game.js";
import { lookup } from "node:dns";
import { request } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";

const providers = ["api.deepseek.com", "api.openai.com"];
const limit = 32 * 1024;
const instructions = [
  "You play one seat in a virtual Texas Hold'em training hand. Use only this decision snapshot.",
  "Estimate your showdown equity from your two cards, the board and observed public actions.",
  "Your level sets style: 0 is a beginner, 1 uses pot odds, 2 balances value bets with selective bluffs.",
  "Seat indexes are zero-based. sb and bb are seat indexes; smallBlind and bigBlind are the posting amounts. Money is remaining chips.",
  "bet is committed this street, total is committed this hand. history: r=street, i=seat, a=action, b=chips added.",
  "Choose action as an integer target total for this street: -1 folds; legal.call checks or calls;",
  "if legal.minRaise is not null, a raise must be between legal.minRaise and legal.max inclusive.",
  'Return only a JSON object {"equity":0.1,"action":-1} with equity from 0 to 1 and a legal action. No explanation.',
].join(" ");

function ensure(ok) {
  if (!ok) throw Error("无效的模型配置或数据");
}

export function modelEndpoint(url) {
  ensure(typeof url === "string" && /^https:\/\/[a-z0-9.-]+(:443)?(\/[a-z0-9_./-]*)?$/i.test(url));
  const endpoint = new URL(url);
  const host = endpoint.hostname;
  const extra = (process.env.MODEL_ALLOWED_HOSTS || "").toLowerCase().split(",").map(s => s.trim());
  ensure(!isIP(host) && host.includes(".") && !host.endsWith(".") && !host.endsWith(".localhost"));
  ensure(providers.includes(host) || extra.includes(host));
  let path = endpoint.pathname.replace(/\/+$/, "");
  if (providers.includes(host)) ensure(/^(\/v1)?(\/chat\/completions)?$/.test(path));
  if (host === "api.openai.com" && !path.startsWith("/v1/")) path = "/v1";
  if (!path.endsWith("/chat/completions")) path += "/chat/completions";
  endpoint.pathname = path;
  return endpoint;
}

// Pin the public IPv4 address in the actual TLS socket lookup. No second DNS
// resolution or automatic redirect can move a credential to another target.
function publicAddress(host, options, callback) {
  lookup(host, { family: 4 }, (err, ip) => {
    if (err) return callback(err);
    const [a, b] = ip.split(".").map(Number);
    if (ip === "168.63.129.16" || a === 0 || a === 10 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 0 || b === 168)) ||
        (a === 198 && (b === 18 || b === 19))) return callback(Error("禁止访问非公网地址"));
    callback(null, ip, 4);
  });
}

function send(url, { headers, body, signal }) {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: "POST", headers, signal, family: 4, lookup: publicAddress, agent: false,
    }, res => {
      if (res.statusCode !== 200) {
        res.destroy();
        reject(Error("模型请求失败"));
        return;
      }
      resolve(new Response(Readable.toWeb(res)));
    });
    req.on("error", reject);
    req.end(body);
  });
}

function number(value) {
  ensure(Number.isSafeInteger(value) && value >= 0);
  return value;
}

function snapshot(v) {
  const card = value => {
    ensure(typeof value === "string" && /^[2-9TJQKA][shdc]$/.test(value));
    return value;
  };
  ensure(v.cards.length === 2 && v.board.length === [0, 3, 4, 5][v.street]);
  const { call, minRaise, max } = v.legal;
  ensure(bigBlindOptions.includes(v.bigBlind) && v.smallBlind === v.bigBlind / 2);
  return {
    seat: number(v.seat), level: number(v.level),
    smallBlind: v.smallBlind, bigBlind: v.bigBlind,
    cards: v.cards.map(card), board: v.board.map(card),
    dealer: number(v.dealer), sb: number(v.sb), bb: number(v.bb),
    street: number(v.street), pot: number(v.pot),
    players: v.players.map(({ money, bet, total, out }) => {
      ensure(typeof out === "boolean");
      return { money: number(money), bet: number(bet), total: number(total), out };
    }),
    history: v.history.map(({ r, i, a, b }) => {
      if (r != null) return { r: number(r) };
      ensure(["小盲","大盲","跟注","弃牌","过牌","加注","下注","全下"].includes(a));
      return { i: number(i), a, b: number(b ?? 0) };
    }),
    legal: { call: number(call), minRaise: minRaise === null ? null : number(minRaise), max: number(max) },
  };
}

async function readDecision(response, legal) {
  if (response.status !== 200 || response.redirected) {
    await response.body?.cancel();
    throw Error();
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    ensure(bytes <= limit);
    chunks.push(chunk);
  }
  const { choices } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  ensure(Array.isArray(choices) && choices.length === 1);
  const { finish_reason, message } = choices[0];
  ensure((!finish_reason || finish_reason === "stop") && !message.tool_calls && !message.function_call);
  const result = JSON.parse(message.content);
  const { equity, action } = result;
  ensure(Object.keys(result).length === 2 && Number.isFinite(equity) && equity >= 0 && equity <= 1);
  ensure(Number.isSafeInteger(action) && (
    action === -1 || action === legal.call ||
    (legal.minRaise !== null && action >= legal.minRaise && action <= legal.max)
  ));
  return { equity, action };
}

export function createAgent(accounts, { transport = send, timeoutMs = 8000 } = {}) {
  return async (view, signal) => {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, timeoutMs);
    try {
      signal?.throwIfAborted();
      signal?.addEventListener("abort", cancel, { once: true });
      const { url, model, key } = accounts.model();
      const endpoint = modelEndpoint(url);
      ensure(typeof key === "string" && key.trim() && typeof model === "string" && model.trim());
      const visible = snapshot(view);
      const body = JSON.stringify({
        model, max_tokens: 256, response_format: { type: "json_object" },
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: JSON.stringify(visible) },
        ],
      });
      const aborted = new Promise((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(Error()), { once: true });
      });
      const decision = Promise.resolve(transport(endpoint, {
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body, signal: controller.signal, method: "POST", redirect: "error",
      })).then(response => readDecision(response, visible.legal));
      return await Promise.race([decision, aborted]);
    } catch {
      throw Error("模型决策不可用");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  };
}
