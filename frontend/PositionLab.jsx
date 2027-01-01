import React, { useState } from "react";
import { ArrowRight, RotateCw, Coins } from "lucide-react";
import "./position-lab.css";

const names = ["你", "小林", "小周", "小陈", "小何", "小叶"];
const layouts = {
  2: [
    [50, 84],
    [50, 16],
  ],
  3: [
    [50, 84],
    [23, 20],
    [77, 20],
  ],
  6: [
    [50, 85],
    [16, 68],
    [16, 32],
    [50, 15],
    [84, 32],
    [84, 68],
  ],
};
const points = (n) => n.toLocaleString("en-US");

export default function PositionLab({ order = false }) {
  const [count, setCount] = useState(3);
  const [dealer, setDealer] = useState(0);
  const [post, setPost] = useState(false);
  const [step, setStep] = useState(0);
  const headsUp = count === 2;
  const sb = headsUp ? dealer : (dealer + 1) % count;
  const bb = (sb + 1) % count;
  const flop = order && post;
  const first = ((flop ? dealer : bb) + 1) % count;
  const anchor = order ? first : dealer;
  const seats = layouts[count].map(([x, y], i) => {
    const index = (i + count - anchor) % count;
    const blind = i === sb ? 10 : i === bb ? 20 : 0;
    const paid = flop || (order && index < step) ? 20 : blind;
    const role =
      i === sb
        ? "小盲 10"
        : i === bb
          ? "大盲 20"
          : i === dealer
            ? "庄位"
            : "普通位";
    return { x, y, index, name: names[i], role, paid, blind };
  });
  const current = seats[(anchor + step) % count];
  const pot = seats.reduce((sum, seat) => sum + seat.paid, 0);
  const next = step + 1 < count;
  function deal(n, d) {
    setCount(n);
    setDealer(d);
    setPost(false);
    setStep(0);
  }

  return (
    <div
      className="position-lab"
      role="group"
      aria-label={order ? "行动顺序演示" : "庄位与盲注演示"}
    >
      <div className="pl-bar">
        <div className="pl-switch" role="group" aria-label="牌桌人数">
          {[2, 3, 6].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={count === n}
              onClick={() => deal(n, 0)}
            >
              {n} 人
            </button>
          ))}
        </div>
        <button
          type="button"
          className="pl-deal"
          onClick={() => deal(count, (dealer + 1) % count)}
        >
          <RotateCw aria-hidden="true" /> 下一手轮庄
        </button>
      </div>
      <div className="pl-caption">
        <span>每人起始 2,000</span>
        <span>初始底池 30</span>
      </div>
      {order && (
        <div className="pl-switch pl-stage" role="group" aria-label="下注轮次">
          {["翻牌前", "翻牌后"].map((text, i) => (
            <button
              key={text}
              type="button"
              aria-pressed={flop === Boolean(i)}
              onClick={() => {
                setPost(Boolean(i));
                setStep(0);
              }}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <div className="pl-ring" data-count={count}>
        <div className="pl-felt">
          <div className="pl-center">
            <span>
              <Coins aria-hidden="true" /> 底池
            </span>
            <strong>{pot}</strong>
          </div>
        </div>
        {seats.map(({ x, y, index, name, paid, role }, i) => (
          <button
            key={name}
            type="button"
            className="pl-player"
            style={{ left: x + "%", top: y + "%" }}
            aria-pressed={index === step}
            onClick={() => setStep(index)}
          >
            {order && (
              <span className="pl-number" aria-label={`第${index + 1}位行动`}>
                {index + 1}
              </span>
            )}
            <span className="pl-name">
              {i === dealer && <b>D</b>}
              {name}
            </span>
            <span className="pl-role">{role}</span>
            <strong>{points(2000 - paid)}</strong>
          </button>
        ))}
      </div>
      <div className="pl-guide" aria-live="polite" aria-atomic="true">
        {order ? (
          <>
            <div className="pl-line">
              <strong>
                第 {step + 1} 位 · {current.name}
              </strong>
              <button
                type="button"
                onClick={() => {
                  if (next) setStep(step + 1);
                  else {
                    setPost(!flop);
                    setStep(0);
                  }
                }}
              >
                {next ? "下一位" : flop ? "重新演示" : "进入翻牌"}{" "}
                <ArrowRight aria-hidden="true" />
              </button>
            </div>
            <div>
              {flop
                ? "翻牌后从庄位顺时针方向的下一位开始"
                : "翻牌前从大盲顺时针方向的下一位开始"}
              ，{names[first]}先行动。
              {flop
                ? "示例中每人已投入 20，本轮依次过牌。"
                : current.paid === 20
                  ? "无人加注，大盲可以过牌。"
                  : `示例中无人加注，${current.name}跟注还需补 ${20 - current.paid} 分。`}
            </div>
          </>
        ) : (
          <>
            <div className="pl-line">
              <strong>
                {current.name} · {current.role}
              </strong>
              <span>点座位看说明</span>
            </div>
            <div>
              {headsUp
                ? "双人桌的庄家兼小盲，对手是大盲。"
                : "D 是庄家按钮，顺时针方向的下两位依次是小盲和大盲。"}
              {current.blind
                ? `${current.name}先付 ${current.blind}，剩 ${points(2000 - current.blind)}。`
                : `${current.name}不用付盲注，仍有 2,000。`}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
