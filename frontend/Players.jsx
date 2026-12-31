import React, { useState, useRef, useEffect } from "react";
import {
  Bot,
  UserRound,
  Users,
  ChevronDown,
  Settings2,
  ChevronRight,
} from "lucide-react";
import { roster } from "./roster.js";
import "./players.css";

export default function Players({ game, room, profile, Avatar, settings }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    const escape = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const { seated, humans, bots, waiting } = roster(game, room, profile);
  return (
    <div ref={root} className="players">
      <button
        ref={trigger}
        title="在桌玩家"
        aria-expanded={open}
        aria-controls={open ? "player-list" : undefined}
        onClick={() => setOpen(!open)}
      >
        <Users />
        {seated.length} / 6 <ChevronDown />
      </button>
      {open && (
        <section className="player-list" id="player-list" aria-label="在桌玩家">
          <div className="player-heading">
            <strong>在桌玩家</strong>
            <span>
              真人 {humans} · 人机 {bots}
            </span>
          </div>
          <div className="player-body">
            {seated.map((p) => (
              <div className="player-line" key={p.i}>
                <Avatar i={p.avatar} />
                <strong title={p.name}>{p.name}</strong>
                {p.me && <span>（你）</span>}
                <span
                  className={"player-tag " + (p.human ? "person" : "robot")}
                >
                  {p.human ? <UserRound /> : <Bot />}
                  {p.identity}
                </span>
              </div>
            ))}
            {waiting.length > 0 && (
              <div className="player-wait">
                等待下一手 · {waiting.length} 位真人
              </div>
            )}
            {waiting.map((m) => (
              <div key={m.name} className="player-line">
                <Avatar i={m.avatar} />
                <strong>{m.name}</strong>
                <span className="player-tag person">
                  <UserRound />
                  真人
                </span>
              </div>
            ))}
          </div>
          <button
            className="manage-players"
            onClick={() => {
              setOpen(false);
              settings();
            }}
          >
            <Settings2 />
            {room ? "房间成员与邀请" : "牌桌设置"}
            <ChevronRight />
          </button>
        </section>
      )}
    </div>
  );
}
