import { randomInt, randomUUID } from "node:crypto";
import { start, act, pot, validBlinds } from "./game.js";

function limits(g) {
  const p = g.p[g.turn];
  const max = p.bet + p.money;
  const opponent = g.p.some((x) => x !== p && !x.out && x.money);
  return {
    call: Math.min(max, g.high),
    minRaise: p.done || max <= g.high || !opponent ? null : Math.min(max, g.high + g.min),
    max,
  };
}

function valid(action, { call, minRaise, max }) {
  return Number.isSafeInteger(action) && (action === -1 || action === call ||
    (minRaise !== null && action >= minRaise && action <= max));
}

// Rebuild the entire context from public events on every decision.
// Never pass a reference to the engine, its deck or another seat's cards.
export function perspective(g) {
  const { turn, board, dealer, sb, bb, street } = g;
  const { level, cards } = g.p[turn];
  return {
    seat: turn, level, cards: [...cards], board: [...board], dealer, sb, bb,
    street, smallBlind: g.bigBlind / 2, bigBlind: g.bigBlind, pot: pot(g),
    players: g.p.map(({ money, bet, total, out }) => ({ money, bet, total, out })),
    history: g.logs.map(({ r, i, a, b }) => r != null ? { r } : { i, a, b }),
    legal: limits(g),
  };
}

function snapshot(table) {
  const { deck, p, ...game } = table.game;
  return { ...game, revision: table.revision, fallback: table.fallback,
    p: p.map((x, i) => ({ ...x, cards: !i || (game.show && !x.out) ? x.cards : [] })),
  };
}

export function createTraining(decide) {
  const tables = new Map();
  function close(token) {
    tables.get(token)?.pending?.abort();
    tables.delete(token);
  }

  async function play(token, data) {
    if (!validBlinds(data, data.cmd === "start" && data.demo === true)) return;
    if (data.cmd === "start") {
      const { id, seats, demo } = data;
      if (!Number.isSafeInteger(id) || id < 1 || typeof demo !== "boolean" ||
          !Array.isArray(seats) || seats.length !== 5 ||
          !seats.every((x) => [null, 0, 1, 2].includes(x)) ||
          !seats.some((x) => x !== null) || (demo && seats.includes(null))) return;
      const bigBlind = demo ? data.bigBlind ?? 20 : tables.get(token)?.game.bigBlind ?? 20;
      const game = start(id, seats, demo, undefined, randomInt, bigBlind);
      close(token);
      const table = { game, revision: randomUUID(), fallback: false };
      table.game.payouts = [];
      tables.set(token, table);
      return snapshot(table);
    }

    const table = tables.get(token);
    if (!table || data.cmd !== "move") return;
    const g = table.game;
    // A revision belongs to one hand, seat and step. Replays only refresh the view.
    if (g.result || data.revision !== table.revision || table.pending) return snapshot(table);
    const legal = limits(g);
    let action = data.action;
    if (g.turn === 0) {
      if (!valid(action, legal)) return;
    } else {
      if (action !== undefined) return;
      const controller = new AbortController();
      table.pending = controller;
      try {
        const result = await decide(perspective(g), controller.signal);
        if (!valid(result.action, legal)) throw Error();
        action = result.action;
      } catch {
        // Check for free or fold. No model output, diagnostics or private data go to clients.
        action = legal.call === g.p[g.turn].bet ? legal.call : -1;
        table.fallback = true;
      } finally {
        delete table.pending;
      }
      if (controller.signal.aborted || tables.get(token) !== table ||
          table.game !== g || table.revision !== data.revision) return;
    }
    table.game = act(g, action);
    table.revision = randomUUID();
    return snapshot(table);
  }
  return { play, close };
}
