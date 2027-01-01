import { score, labels, type, rounds } from "./game.js";

export function dayKey(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function handDay(h) {
  if (h.endedAt) return dayKey(new Date(h.endedAt));
  const parts = h.time?.match(/^(\d{4})\D+(\d+)\D+(\d+)/);
  return parts ? dayKey(new Date(+parts[1], +parts[2] - 1, +parts[3])) : "";
}
export function decisions(hand) {
  let street = 0,
    board = [],
    pool = 0,
    spent = 0,
    bets = [],
    active = 1 + hand.p.slice(1).filter((p) => p.level != null).length;
  const choices = [];
  const startingMoney = hand.p[0].startingMoney ?? 2000;
  for (const { i, a, b = 0, r, cards, aiName, due: recordedDue } of hand.logs) {
    if (r != null) {
      street = r;
      board = cards || [];
      bets = Array(6).fill(0);
      continue;
    }
    const due =
      recordedDue ??
      Math.min(startingMoney - spent, Math.max(...bets) - bets[0]);
    if (i === 0) {
      if (!aiName && !["小盲", "大盲"].includes(a) && !(hand.demo && street === 0)) {
        const action = a === "全下" ? (b > due ? "加注" : "跟注") : a;
        choices.push({
          street,
          board,
          pool,
          due,
          b,
          action,
          active,
          total: bets[0] + b,
          hole: hand.p[0].cards,
        });
      }
      spent += b;
    }
    if (a === "弃牌") active--;
    pool += b;
    bets[i] += b;
  }
  return choices;
}

// Only public cards and the player's own hand enter a rollout.
function equity(d, trials) {
  const known = [...d.hole, ...d.board];
  const deck = [..."23456789TJQKA"]
    .flatMap((v) => [..."shdc"].map((s) => v + s))
    .filter((c) => !known.includes(c));
  let seed = known
    .join("")
    .split("")
    .reduce((v, c) => (Math.imul(v, 31) + c.charCodeAt(0)) | 0, 17);
  let share = 0;
  for (let n = 0; n < trials; n++) {
    let end = deck.length;
    const draw = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const i = Math.floor((seed / 4294967296) * end);
      const c = deck[i];
      deck[i] = deck[--end];
      deck[end] = c;
      return c;
    };
    const board = d.board.slice();
    while (board.length < 5) board.push(draw());
    const me = score([...board, ...d.hole]);
    let ties = 1;
    for (let j = 1; j < d.active; j++) {
      const other = score([...board, draw(), draw()]);
      if (other > me) {
        ties = 0;
        break;
      }
      if (other === me) ties++;
    }
    if (ties) share += 1 / ties;
  }
  return share / trials;
}
const pct = (x) => (100 * x).toFixed(1) + "%";
export function analyze(hand, trials = 600) {
  const moves = decisions(hand);
  if (!moves.length) return { id: hand.id, notes: [] };
  const notes = moves.map((d) => {
    const { action, street, board, pool, due, b, total, hole, active } = d;
    const ratio = due / (pool + due),
      size = pool ? b / pool : 0;
    const title =
      rounds[street] +
      " · " +
      action +
      (action === "加注" ? "到 " + total : b ? " " + b : "");
    const context =
      "底池 " +
      pool +
      " · " +
      active +
      " 人 · " +
      labels[type([...hole, ...board])];
    let tag = "",
      tip = "",
      priority = 0,
      math = "";
    if (due && (action === "跟注" || action === "弃牌")) {
      const eq = equity(d, trials);
      math =
        "跟注需 " +
        due +
        "，盈亏平衡胜率 " +
        pct(ratio) +
        "，模拟胜率 " +
        pct(eq) +
        "。";
      if (action === "跟注" && eq < ratio - 0.06) {
        tag = "跟注成本偏高";
        priority = 3;
        tip =
          "即使对手随机持牌，模拟胜率也低于跟注门槛。下次优先考虑弃牌，尤其是身后还有人可能加注时。";
      } else if (action === "弃牌" && eq > ratio + 0.18 && due <= pool * 0.35) {
        tag = "小额下注前弃牌";
        priority = 2;
        tip =
          "这次跟注成本较低。先列出对手会用哪些更弱的牌下注，再判断是否值得继续。对手只用强牌下注时，弃牌仍可能合理。";
      } else if (
        action === "跟注" &&
        due > pool * 0.5 &&
        type([...hole, ...board]) <= 1 &&
        street
      ) {
        tag = "弱牌面对大注";
        priority = 2;
        tip =
          street === 3
            ? "河牌已没有补牌机会。列出对手可能诈唬的组合，再判断能否达到跟注门槛。"
            : "面对超过半池的下注，先数能真正反超的补牌，再考虑下一轮继续跟注的成本。";
      } else {
        tip =
          eq < ratio
            ? "模拟胜率低于跟注门槛。若对手偏向强牌，弃牌更有依据。"
            : "模拟胜率高于跟注门槛，但对手可能只用强牌下注。试着列举你能击败的牌，再决定是否跟注。";
      }
    } else if (action === "下注" || action === "加注") {
      if (size > 1.5 && (!street || type([...hole, ...board]) < 2)) {
        tag = "大额投入";
        priority = 2;
        tip =
          "这次新增投入是行动前底池的 " +
          size.toFixed(1) +
          " 倍。若想拿价值，先找出会跟注的更弱牌。若想诈唬，比较较小金额能否让同样的牌弃掉。";
      } else
        tip =
          "本次投入 " +
          b +
          "。回看对手的回应，想想下注希望哪些更弱的牌跟注，或哪些更强的牌弃牌。";
    } else if (
      street === 3 &&
      type([...hole, ...board]) >= 3 &&
      score([...hole, ...board]) > score(board)
    ) {
      tag = "河牌价值机会";
      priority = 1;
      tip =
        "手牌改善了公共牌且至少有三条。若对手会用较弱成牌跟注，可比较小额价值下注与过牌的收益。";
    } else
      tip =
        "可以免费过牌。回看下一步，想想下注能否从更弱牌获得价值，或让对手放弃有胜率的听牌。";
    return { title, context, board, tag, math, tip, priority };
  });
  return { id: hand.id, notes };
}
