// Only positions enter the animation layer. Keep the last observed snapshot
// even when skipping so already visible cards are never dealt on resume.
export function planDeal(previous, next) {
  if (!next || next.skip) return [];
  const { table, id, board, sb, seats } = next;
  if (!Number.isInteger(board) || board < 0 || board > 5) return [];

  const events = [];
  if (previous && previous.table === table && previous.id === id) {
    if (!Number.isInteger(previous.board) || previous.board < 0) return [];
    for (let index = previous.board; index < board; index++)
      events.push({ seat: -1, index });
    return events;
  }

  // Joining after the flop or observing a completed hand is not a new deal.
  if (next.demo || next.finished || board !== 0 || !Array.isArray(seats))
    return [];
  const occupied = new Set(seats);
  if (occupied.size < 2 || !occupied.has(sb) ||
      seats.some(seat => !Number.isInteger(seat) || seat < 0 || seat > 5))
    return [];

  // The button gets the last card. Heads-up it is also the small blind.
  const first = occupied.size === 2 ? sb + 1 : sb;
  for (let index = 0; index < 2; index++) {
    for (let offset = 0; offset < 6; offset++) {
      const seat = (first + offset) % 6;
      if (occupied.has(seat)) events.push({ seat, index });
    }
  }
  return events;
}
