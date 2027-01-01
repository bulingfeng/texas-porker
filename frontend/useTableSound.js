import { useCallback, useEffect, useRef, useState } from "react";

const preference = "pocketTableMuted";
function readMuted() {
  try {
    return localStorage.getItem(preference) === "1";
  } catch {
    return false;
  }
}

// Keep only public event positions, not a second copy of the hand.
export function soundEvents(cursor, game, fast, paid) {
  if (!game?.revision || game.online) return [];
  const { id, logs, turn, result } = game;
  const fresh = cursor.id !== id;
  if (fresh) Object.assign(cursor, { id, count: 0, paid: false, fast: false });
  const skip = fast || cursor.fast;
  cursor.fast = fast;

  if (result && paid && !cursor.paid) {
    cursor.paid = true;
    cursor.count = logs.length;
    return ["payout"];
  }
  if (logs.length <= cursor.count || cursor.paid) return [];
  const start = cursor.count;
  cursor.count = logs.length;
  if (skip) return [];
  const events = [];
  // The initial demo snapshot includes historical bets. Don't replay them.
  if (fresh) events.push("deal");
  else {
    const additions = logs.slice(start);
    if (additions.some(l => l.b > 0 && l.i != null)) events.push("chips");
    if (!result && additions.some(l => l.r > 0 && l.r < 4)) events.push("deal");
  }
  if (turn === 0 && !result) events.push("turn");
  return events;
}

// One short mono buffer per update. Stagger simultaneous cues on the audio
// timeline so one stop() also cancels every pending sound in this update.
function render(context, events) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(rate * events.length * 0.15), rate);
  const samples = buffer.getChannelData(0);
  function hit(at, frequency, decay, volume, noise = 0) {
    const offset = Math.floor(rate * at);
    let last = 0;
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / rate;
      if (t > decay * 6) break;
      const random = Math.random() * 2 - 1;
      const wave = Math.sin(2 * Math.PI * frequency * t);
      const envelope = Math.min(t * 1300, 1) * Math.exp(-t / decay);
      samples[i] += volume * envelope * (wave + noise * (random - last));
      last = random;
    }
  }
  events.forEach((event, i) => {
    const at = i * 0.15;
    if (event === "deal") {
      hit(at, 0, 0.016, 0.11, 1);
      hit(at + 0.046, 0, 0.018, 0.09, 1);
    } else if (event === "turn") {
      hit(at, 850, 0.025, 0.14);
      hit(at, 1910, 0.012, 0.035);
    } else {
      const offsets = event === "payout" ? [0, 0.018, 0.046, 0.064, 0.095] : [0, 0.032];
      offsets.forEach((delay, n) => {
        hit(at + delay, 2360 - (n % 2) * 550, 0.006, 0.105, 0.4);
        hit(at + delay, 420, 0.012, 0.07);
      });
    }
  });
  return buffer;
}

export function createTableAudio(setBlocked) {
  let context, source;
  function stop() {
    if (!source) return;
    const active = source;
    source = null;
    active.onended = null;
    try { active.stop(); } catch {}
    try { active.disconnect(); } catch {}
  }
  function close() {
    stop();
    if (!context) return;
    const old = context;
    context = null;
    old.onstatechange = null;
    try { old.close().catch(() => {}); } catch {}
  }
  function unlock() {
    try {
      if (!context || context.state === "closed")
        context = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
      const current = context;
      const status = () => {
        if (current !== context) return;
        const blocked = current.state !== "running";
        if (blocked) stop();
        setBlocked(blocked);
      };
      current.onstatechange = status;
      status();
      if (current.state !== "running") current.resume().then(status, status);
    } catch {
      setBlocked(true);
    }
  }
  function play(events) {
    if (!events.length) return;
    stop();
    try {
      if (context?.state !== "running") return setBlocked(true);
      const node = context.createBufferSource();
      source = node;
      node.buffer = render(context, events);
      node.connect(context.destination);
      node.onended = () => {
        if (node === source) {
          source = null;
          node.disconnect();
        }
      };
      node.start();
    } catch {
      stop();
      setBlocked(true);
    }
  }
  return { play, unlock, stop, close };
}

export function useTableSound(game, enabled, fast, paid) {
  const [muted, setMuted] = useState(readMuted);
  const [blocked, setBlocked] = useState(false);
  const audio = useRef(null);
  const cursor = useRef({});
  if (!audio.current) audio.current = createTableAudio(setBlocked);
  const unlock = useCallback(() => {
    if (!muted) audio.current.unlock();
  }, [muted]);
  function toggle() {
    if (blocked && !muted) return unlock();
    const next = !muted;
    setMuted(next);
    if (next) audio.current.close();
    else audio.current.unlock();
    try { localStorage.setItem(preference, next ? "1" : "0"); } catch {}
  }
  useEffect(() => {
    const player = audio.current;
    return () => player.close();
  }, []);
  useEffect(() => {
    const player = audio.current;
    const previous = cursor.current;
    if (!enabled || muted || (fast && !previous.fast) || game?.id !== previous.id) player.stop();
    const events = soundEvents(previous, game, fast, paid);
    if (enabled && !muted) player.play(events);
  }, [game, enabled, muted, fast, paid]);
  return { unlock, toggle, muted, blocked };
}
