import { levels } from "./game.js";

// Room snapshots rotate seats so index zero is always the viewer.
// A fold ends participation in the hand but does not free a seat.
export function roster(game, room, profile) {
  const seated = [];
  for (const [i, player] of game.p.entries()) {
    const me = i === 0;
    const human = game.online ? player.human : me;
    if (!human && player.level == null) continue;
    const local = !game.online && me;
    const name = local ? profile.name : player.name;
    const managed = !human && game.online && name.endsWith("·托管");
    seated.push({
      i,
      me,
      human,
      name: managed ? name.slice(0, -3) : name,
      avatar: game.online ? player.avatar : local ? profile.avatar : i,
      identity: human
        ? "真人"
        : "人机 · " + (managed ? "托管" : levels[player.level]),
    });
  }
  const humans = seated.filter((p) => p.human).length;
  const waiting = room?.members.filter((m) => m.waiting) ?? [];
  return { seated, humans, bots: seated.length - humans, waiting };
}
