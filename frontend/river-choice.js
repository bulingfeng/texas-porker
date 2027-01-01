import { guidedHand } from "./course-content.js";
import { act } from "./game.js";

export function riverChoices() {
  const river = guidedHand().find(
    (g) =>
      g.street === 3 &&
      g.turn === 0 &&
      g.high === 0 &&
      g.p[1].last === "过牌" &&
      g.p[2].last === "过牌",
  );
  if (!river) throw Error("教学牌局缺少河牌双过后的决策点");

  function compare(cards, response) {
    const hand = structuredClone(river);
    hand.p[1].name = "小林";
    hand.p[2].name = "小周";
    hand.p[1].cards = cards.split(" ");
    const check = act(hand, 0);
    const afterLin = act(act(hand, 60), response);
    const bet = act(afterLin, -1);
    return { check, bet };
  }

  return [compare("Kd Qc", 60), compare("Kd Qc", -1), compare("8c 8h", 60)];
}
