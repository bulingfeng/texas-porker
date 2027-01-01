import { labels, rounds, type } from "./game.js";

export function positions(g, seat) {
  const roles = [];
  const amount = g.bigBlind ?? 20;
  if (g.dealer === seat) roles.push("D 庄家");
  if (g.sb === seat) roles.push("小盲 " + amount / 2);
  if (g.bb === seat) roles.push("大盲 " + amount);
  return roles;
}

export function settlementSteps(before, g) {
  if (!g.result) return [];
  const steps = [];
  if (g.show) {
    for (const size of [3, 4, 5]) {
      if (before < size && size <= g.board.length)
        steps.push({ size, title: rounds[size - 2], duration: 900 });
    }
  }
  steps.push({
    size: g.board.length,
    title: g.show ? "摊牌比大小" : "其余玩家弃牌",
    duration: 1600,
    reveal: true,
  });
  steps.push({ size: g.board.length, title: "分配底池", paid: true, reveal: true, duration: 1200 });
  return steps;
}

export function settlement(g) {
  const pots = g.payouts.map(({ refund, credits }, i) => ({
    title: refund ? "退回未跟注额" : i ? "边池 " + i : "主池",
    refund,
    shares: Object.entries(credits).map(([key, amount]) => ({ seat: Number(key), amount })),
  }));
  const seats = g.p.map((p, seat) => {
    const refund = pots.filter(x => x.refund).reduce((n, x) =>
      n + (x.shares.find(s => s.seat === seat)?.amount ?? 0), 0);
    return {
      award: p.money - p.startingMoney + p.total - refund,
      refund,
      hand: g.show && !p.out && p.cards.length === 2 ? labels[type([...p.cards, ...g.board])] : "",
    };
  });
  return { pots, seats };
}
