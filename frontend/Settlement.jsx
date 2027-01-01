import React from "react";
import { Trophy, ArrowRight } from "lucide-react";
import { positions } from "./settlement.js";
import "./settlement.css";

const fmt = n => n.toLocaleString("en-US");
const signed = n => (n > 0 ? "+" : "") + fmt(n);
const name = (g, seat) => seat === 0 ? "我" : g.p[seat].name;

export function PositionTags({ game, seat }) {
  const roles = positions(game, seat);
  if (!roles.length) return null;
  return <div className="position-tags">
    {roles.map(text => <span key={text} data-role={text[0]}>{text}</span>)}
  </div>;
}

export function SettlementBar({ game, result, frame, skip, details, next, busy }) {
  const winners = result.seats.flatMap(({ award, hand }, i) =>
    award ? [name(game, i) + (hand ? " · " + hand : "") + (frame && !frame.paid ? "" : " +" + fmt(award))] : []);
  const reason = game.show ? "摊牌" : "其余玩家弃牌";
  return <div className="settlement-bar" aria-live="polite">
    <div className="settlement-copy">
      <strong><Trophy />{frame?.title || reason + " · 结算完成"}</strong>
      {frame && !frame.reveal ? "依次发出剩余公共牌" :
        <div className="award-list">{winners.map(text => <span key={text}>{text}</span>)}</div>}
      {!frame && <div className="my-balance">
        本手净盈亏 <b>{signed(game.net)}</b>　余额 {fmt(game.p[0].money)}
      </div>}
    </div>
    {frame ? <button onClick={skip}>跳过动画</button> : <>
      <button onClick={details}>结算明细</button>
      <button className="primary" disabled={busy} onClick={next}>下一手 <ArrowRight /></button>
    </>}
  </div>;
}

export function SettlementDetails({ game, result }) {
  const me = game.p[0], own = result.seats[0];
  return <div className="settlement-detail">
    <p>{game.show ? "摊牌比大小，平分时按实际分配列出。" : "其余玩家均已弃牌，直接获胜，无需摊牌。"}</p>
    {result.pots.map(({ title, shares }, index) =>
      <section key={index}>
        <b>{title} · {fmt(shares.reduce((n, x) => n + x.amount, 0))}</b>
        {shares.map(({ seat, amount }) => <div key={seat}>
          {name(game, seat)} {result.seats[seat].hand}
          <strong>+{fmt(amount)}</strong>
        </div>)}
      </section>)}
    <p>我的投入 {fmt(me.total)}　分得 {fmt(own.award)}　退回 {fmt(own.refund)}</p>
    <b>净盈亏 {signed(game.net)}　余额 {fmt(me.startingMoney)} → {fmt(me.money)}</b>
  </div>;
}
