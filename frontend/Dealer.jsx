import React, { useLayoutEffect, useRef } from "react";
import { planDeal } from "./deal-plan.js";
import { animateDeal } from "./deal-motion.js";
import "./dealer.css";

// All coordinates are in the original 1254px portrait. The overlapping joints
// keep the cuff over the elbow and the thumb over the card during the throw.
export function Dealer({ prepare }) {
  return (
    <div className={"dealer dealer-rig" + (prepare ? " preparing" : "")} aria-hidden="true">
      <img src="/dealer.png" alt="" draggable="false" />
      <svg viewBox="0 0 1254 1254" focusable="false">
        <defs>
          <linearGradient id="fingers" x2="0" y2="1">
            <stop stopColor="#f7c6a9" />
            <stop offset="1" stopColor="#8c4233" />
          </linearGradient>
          <linearGradient id="cuff-shadow" x2="0" y2="1">
            <stop stopColor="#824636" />
            <stop offset="1" stopColor="#dd966d" />
          </linearGradient>
          <image id="dealer-art" href="/dealer.png" width="1254" height="1254" />
          <clipPath id="dealer-body">
            <path d="M0 0H1254V1254H490L462 1150 413 1115 381 1036 323 834 269 580H0Z" />
          </clipPath>
          <clipPath id="dealer-sleeve">
            <path d="M100 558H360Q494 600 448 803L421 889Q456 956 363 1029L367 952Q330 827 227 896L199 991 106 964Z" />
          </clipPath>
          <clipPath id="dealer-arm">
            <path d="M205 984Q215 846 315 857Q447 897 335 1062L301 1100 194 1019Z" />
          </clipPath>
          <clipPath id="dealer-hand">
            <path d="M75 1042L196 983Q302 905 340 1014L352 1116H263L221 1234H70Z" />
          </clipPath>
          <clipPath id="dealer-thumb">
            <path d="M257 1050L334 1049 322 1134Q320 1162 291 1158Q260 1156 257 1108Z" />
          </clipPath>
          <clipPath id="dealer-held">
            <path d="M261 1116H410Q424 1116 428 1126L474 1254H216Z" />
          </clipPath>
        </defs>
        <path d="M378 981L431 998 516 1158Q414 1152 405 1138Q411 1098 378 981" fill="#171323" />
        <use href="#dealer-art" clipPath="url(#dealer-body)" />
        <g className="deal-shoulder">
          <path fill="url(#cuff-shadow)" d="M204 948Q217 831 336 852L390 946Q367 1001 321 1009Q219 1010 204 948Z" />
          <g className="deal-elbow">
            <use href="#dealer-art" clipPath="url(#dealer-arm)" />
            <g className="deal-wrist">
              <path d="M177 1153Q255 1150 277 1165C299 1182 273 1201 253 1198Q265 1228 211 1219Z"
                stroke="#793625" strokeWidth="3" fill="url(#fingers)" />
              <use href="#dealer-art" clipPath="url(#dealer-hand)" />
              <use className="deal-held" href="#dealer-art" clipPath="url(#dealer-held)" />
              <use href="#dealer-art" clipPath="url(#dealer-thumb)" />
            </g>
          </g>
          <use href="#dealer-art" clipPath="url(#dealer-sleeve)" />
        </g>
      </svg>
    </div>
  );
}

// Keep the cursor above the keyed arena, including when a tab hides the table.
// No card values, player names, game callbacks or credentials enter this hook.
export function useDealer({ table, id, seats, sb, board, demo, finished, skip }) {
  const arena = useRef(null);
  const last = useRef(null);
  const motion = useRef(null);
  useLayoutEffect(() => () => motion.current?.(), []);
  useLayoutEffect(() => {
    const previous = last.current;
    const next = { table, id, seats, sb, board, demo, finished, skip };
    last.current = next;
    const changed = previous?.table !== table || previous?.id !== id;
    if (skip || changed || (finished && !previous?.finished)) motion.current?.();
    if (!arena.current || skip) return;
    const events = planDeal(previous, next);
    if (!events.length) return;
    motion.current?.();
    motion.current = animateDeal(arena.current, events, () => { motion.current = null; });
  });
  return arena;
}
