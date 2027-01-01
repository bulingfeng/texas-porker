const ease = t => t * t * (3 - 2 * t);
const blend = (a, b, t) => a + (b - a) * t;
const rest = [0, 0, 0];
const draw = [-17, -43, 12];
const release = 0.52;

function aim(direction) {
  return [-4 - 6 * direction, -10 - 18 * direction, -2 - 17 * direction];
}

function pose(joints, angles) {
  const pivots = ["352 685", "290 885", "266 1002"];
  joints.forEach((joint, i) => joint.setAttribute("transform",
    "rotate(" + angles[i] + " " + pivots[i] + ")"));
}

function moveArm(joints, t, direction, first, last) {
  const throwPose = aim(direction);
  const follow = throwPose.map((a, i) => a + [2, 7, 11][i]);
  const keys = [[0, first ? rest : draw], [.23, draw], [release, throwPose],
    [.66, follow], [1, last ? rest : draw]];
  for (let i = 1; i < keys.length; i++) {
    const [end, b] = keys[i];
    if (t > end) continue;
    const [start, a] = keys[i - 1];
    pose(joints, a.map((v, j) => blend(v, b[j], ease((t - start) / (end - start)))));
    break;
  }
}

export function animateDeal(arena, events, onFinish) {
  const rig = arena.querySelector(".dealer-rig");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!rig || reduced.matches || document.hidden || !window.requestAnimationFrame || !window.DOMPoint) return;
  const joints = ["shoulder", "elbow", "wrist"].map(name => rig.querySelector(".deal-" + name));
  const held = rig.querySelector(".deal-held");
  const cards = events.map(({ seat, index }) => {
    const selector = seat === -1 ? ".board" : ".s" + seat + " .hand";
    return { seat, index, target: arena.querySelector(selector)?.children[index] };
  }).filter(c => c.target);
  if (!cards.length) return;
  const cadence = cards[0].seat >= 0 ? 240 : cards.length === 1 ? 390 : 215;
  const flightTime = 265;
  const start = performance.now();
  let raf;
  function stop() {
    cancelAnimationFrame(raf);
    rig.classList.remove("dealing");
    held.style.opacity = "";
    joints.forEach(joint => joint.removeAttribute("transform"));
    for (const card of cards) {
      card.flight?.remove();
      card.target.style.visibility = "";
    }
    reduced.removeEventListener?.("change", stop);
    document.removeEventListener("visibilitychange", stop);
    arena.removeEventListener("pointerdown", stop);
    onFinish();
  }

  function tick(now) {
    const elapsed = Math.max(0, now - start);
    const box = arena.getBoundingClientRect();
    const portrait = rig.getBoundingClientRect();
    const beat = elapsed / cadence;
    const active = Math.floor(beat);
    if (!box.width || !rig.isConnected) return stop();

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card.landed || beat < i) continue;
      const t = beat - i;
      const target = card.target.getBoundingClientRect();
      const x = target.left + target.width / 2;
      const y = target.top + target.height / 2;
      const direction = Math.max(-1, Math.min(1, (x - box.left - box.width / 2) / (box.width * .4)));
      if (t >= release && !card.flight) {
        // Project the hand's release point through all three joint rotations.
        pose(joints, aim(direction));
        const matrix = joints[2].getScreenCTM();
        if (!matrix) return stop();
        const origin = new DOMPoint(345, 1180).matrixTransform(matrix);
        card.u = (origin.x - portrait.left) / portrait.width;
        card.v = (origin.y - portrait.top) / portrait.height;
        const flight = document.createElement("span");
        flight.className = "deal-flight";
        flight.setAttribute("aria-hidden", "true");
        arena.append(flight);
        card.flight = flight;
      }
      if (i === active) {
        moveArm(joints, t, direction, i === 0, i === cards.length - 1);
        held.style.opacity = t < release || t > .91 ? "1" : "0";
      }
      if (!card.flight) continue;
      const progress = (t - release) * cadence / flightTime;
      if (progress >= 1) {
        card.target.style.visibility = "";
        card.flight.remove();
        card.landed = true;
        continue;
      }
      const sx = portrait.left + portrait.width * card.u;
      const sy = portrait.top + portrait.height * card.v;
      const p = 1 - (1 - progress) ** 1.6;
      const arc = 4 * progress * (1 - progress);
      const dx = blend(sx, x, p) - box.left - 16;
      const dy = blend(sy, y, p) - box.top - 22 - arc * Math.min(38, box.height * .065);
      const angle = (card.seat < 0 ? 0 : card.index ? 10 : -10) * p + 24 * direction * arc;
      const scale = blend(portrait.width / 170, card.target.offsetWidth / 32, p);
      card.flight.style.transform = "translate(" + dx + "px," + dy + "px) rotate(" +
        angle + "deg) scale(" + scale + "," + scale * (.46 + .54 * p) + ")";
    }
    if (active >= cards.length) {
      pose(joints, rest);
      held.style.opacity = "";
    }
    if (cards.every(card => card.landed)) return stop();
    raf = requestAnimationFrame(tick);
  }
  rig.classList.add("dealing");
  for (const {target} of cards) target.style.visibility = "hidden";
  reduced.addEventListener?.("change", stop);
  document.addEventListener("visibilitychange", stop);
  arena.addEventListener("pointerdown", stop);
  raf = requestAnimationFrame(tick);
  return stop;
}
