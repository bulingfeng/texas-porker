import React, { useState } from "react";
import {
  Check,
  ChevronRight,
  ArrowRight,
  RotateCcw,
  GraduationCap,
} from "lucide-react";

const lessons = [
  {
    title: "一手牌怎么玩",
    text: "每人拿 2 张只有自己能看的底牌，桌面最多发出 5 张大家共用的公共牌。你可以让其他人全部弃牌，或在摊牌时亮出最强的 5 张牌来赢得底池。",
    hole: "As Ks",
    board: "Kh 8s 4c",
    steps: ["翻牌前", "翻牌 · 3 张", "转牌 · 1 张", "河牌 · 1 张"],
    q: "桌上刚翻出 3 张公共牌，现在是哪一轮？",
    answers: ["翻牌前", "翻牌圈", "转牌圈"],
    correct: 1,
    why: "第一次同时翻出 3 张，叫翻牌。之后转牌、河牌各加 1 张。每轮都有一次下注的机会，若只剩一人就提前结束。",
  },
  {
    title: "位置与盲注",
    text: "以三人桌为例，D 是庄家按钮。顺时针接下来两人分别放小盲和大盲。盲注是发牌前必须放进底池的筹码。每手结束后，按钮顺时针移动一位。",
    hole: "Ac Qc",
    board: "",
    steps: ["你 · D", "小盲 10", "大盲 20"],
    q: "三人都在局中，翻牌前第一个行动的是谁？",
    answers: ["小盲", "大盲", "你（D）"],
    correct: 2,
    why: "翻牌前从大盲左边第一位开始，三人桌正好轮到按钮。翻牌后则从按钮左边仍可行动的第一位开始。单挑时按钮兼小盲，翻牌前先行动。",
  },
  {
    title: "轮到我怎么选",
    text: "没人下注时可以过牌或下注。面对下注，可以弃牌退出、跟注补齐，或加注抬高金额。把剩余筹码全部投入叫全下。",
    hole: "Jd Js",
    board: "9s 5h 2c",
    steps: ["对手下注 80", "你已投 0", "轮到你"],
    q: "你想继续看下一张，又不想抬高价格，该怎么做？",
    answers: ["过牌", "跟注 80", "加注到 160"],
    correct: 1,
    why: "有人下注后不能免费过牌。跟注只需补足差额，若身后还有人加注，你仍需要再次决定。弃牌后无法赢得这手的底池。",
  },
  {
    title: "牌型大小",
    text: "从所有可用的牌中挑最强的 5 张。下方牌型按从强到弱排列，点一下就能查看例子。花色本身不分大小。",
    hole: "Th 9h",
    board: "Ah 5h 2h Kc Kd",
    q: "这手牌你能组成什么最强牌型？",
    answers: ["同花", "一对", "顺子"],
    correct: 0,
    why: "你有 A、10、9、5、2 五张红心，能组成同花。它比桌面的一对 K 更强。A 可以组成 A2345 或 10JQKA，不能跨越首尾相连。",
  },
  {
    title: "摊牌与平分",
    text: "可以用 0、1 或 2 张底牌凑出最佳五张。同牌型先比主要组合，再逐张比剩余的踢脚牌。最佳五张完全一样就平分同一个底池。",
    hole: "As 2d",
    board: "9c Td Jh Qs Kd",
    villain: "Ah 8h",
    q: "你和对手都拿到了 A，谁赢？",
    answers: ["我赢", "对手的 8 更大", "平分底池"],
    correct: 2,
    why: "双方都用 A 和公共牌 10、J、Q、K 组成 A 高顺子。2 和 8 都不在最佳五张里，不参与比较。",
  },
  {
    title: "自定义加注",
    text: "无限注牌桌的“加注到”指本轮累计金额。通常最小加注增量等于上一次完整下注或加注的增量。筹码不够时可以短码全下。",
    hole: "As Ks",
    board: "Kh 8s 4c",
    steps: ["对手首次下注 80", "你已投 0", "剩余 1,940"],
    q: "本轮对手首次下注 80，你最少可以加注到多少？",
    answers: ["100", "160", "240"],
    correct: 1,
    why: "当前最高是 80，最少再提高 80，所以填 160。如果输入 260，代表这一轮你总共投入 260。全下只能赢取自己有资格参与的底池。",
  },
  {
    title: "跟注值不值",
    text: "先算跟注门槛。跟注额 ÷（当前底池 + 跟注额），就是没有后续下注且不计抽水时的盈亏平衡胜率。当前底池已包含对手下注。",
    hole: "Ah Jh",
    board: "Kh 7h 2s 4c 9d",
    steps: ["河牌底池 320", "跟注 80", "最终底池 400"],
    q: "单挑河牌，跟注 80 即摊牌，至少需要多少胜率才不亏？",
    answers: ["20%", "25%", "40%"],
    correct: 0,
    why: "80 ÷ (320 + 80) = 20%。你只有 A 高，听花也已经落空。还要判断对手有多少诈唬能被你击败，门槛本身并不表示应该跟注。",
  },
];
const examples = [
  ["同花顺", "9s 8s 7s 6s 5s", "同花色的五张连续牌，最大的是皇家同花顺。"],
  ["四条", "Qc Qd Qs Qh 2s", "四张点数相同，另加一张。"],
  ["葫芦", "8s 8h 8c Kd Kh", "三条加一对，先比三条。"],
  ["同花", "Ah Th 9h 5h 2h", "五张同一花色，不连续。"],
  ["顺子", "6s 5h 4d 3s 2c", "五张点数连续，花色不限。"],
  ["三条", "Js Jh Jc 8c 2d", "三张点数相同，另两张不同。"],
  ["两对", "As Ad 7s 7d 6c", "两组对子，先比较较大的对子。"],
  ["一对", "Ks Kh Qd 9s 6c", "一组对子，另三张不同。"],
  ["高牌", "As Qh 9c 5s 3d", "以上牌型都没有，从最大的一张开始比。"],
];

const split = (s) => (s ? s.split(" ") : []);
export default function Course({ Cards, play, user }) {
  const key = "pocketCourseV1:" + user.id;
  const [passed, setPassed] = useState(() =>
    JSON.parse(localStorage.getItem(key) || "[]"),
  );
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      lessons.findIndex((_, i) => !passed.includes(i)),
    ),
  );
  const [choice, setChoice] = useState(null);
  const [example, setExample] = useState(0);
  const l = lessons[index],
    correct = choice === l.correct;
  function go(i) {
    setIndex(i);
    setChoice(null);
  }
  function answer(i) {
    setChoice(i);
    if (i === l.correct && !passed.includes(index)) {
      const next = [...passed, index];
      setPassed(next);
      localStorage.setItem(key, JSON.stringify(next));
    }
  }
  const remaining = lessons.findIndex((_, i) => !passed.includes(i));
  return (
    <div className="course">
      <div className="course-head">
        <h2>课程教学</h2>
        <button className="primary" onClick={play}>
          上桌练习 <ArrowRight />
        </button>
      </div>
      <div className="course-grid">
        <section className="syllabus">
          <h3>
            <GraduationCap />
            新手入门 <div className="spacer" />
            {passed.length} / {lessons.length}
          </h3>
          <progress value={passed.length} max={lessons.length} />
          <div>
            {lessons.map((item, i) => (
              <button
                className={i === index ? "selected" : ""}
                key={i}
                onClick={() => go(i)}
              >
                <b>{passed.includes(i) ? <Check /> : i + 1}</b>
                {item.title}
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
        <div className="lesson" key={index}>
          <small>第 {index + 1} 课 · 实战案例</small>
          <h2>{l.title}</h2>
          <p>{l.text}</p>
          <div className="practice">
            {l.villain && (
              <div>
                对手 <Cards cards={split(l.villain)} />
              </div>
            )}
            <div>
              公共牌{" "}
              <Cards
                cards={Array.from({ length: 5 }, (_, i) => split(l.board)[i])}
              />
            </div>
            <div>
              我的底牌 <Cards cards={split(l.hole)} />
            </div>
          </div>
          {l.steps && (
            <div className="steps">
              {l.steps.map((s, i) => (
                <span key={s}>
                  {i > 0 && <ChevronRight />}
                  {s}
                </span>
              ))}
            </div>
          )}
          {index === 3 && (
            <div className="rank-guide">
              {examples.map(([name], i) => (
                <button
                  className={example === i ? "selected" : ""}
                  key={i}
                  onClick={() => setExample(i)}
                >
                  {i + 1} {name}
                </button>
              ))}
              <div>
                <Cards cards={split(examples[example][1])} />
                <span>{examples[example][2]}</span>
              </div>
            </div>
          )}
          <h3>{l.q}</h3>
          <div className="answers">
            {l.answers.map((s, i) => (
              <button
                key={s}
                className={choice === i ? (correct ? "right" : "wrong") : ""}
                onClick={() => answer(i)}
              >
                {s}
              </button>
            ))}
          </div>
          {choice !== null && (
            <div
              role="status"
              className={"feedback " + (correct ? "right" : "wrong")}
            >
              <b>
                {correct
                  ? "答对了！"
                  : "再想一想，正确答案是「" + l.answers[l.correct] + "」。"}
              </b>
              {l.why}
            </div>
          )}
          <div className="learn-actions">
            <button disabled={!index} onClick={() => go(index - 1)}>
              上一课
            </button>
            {choice !== null && (
              <button onClick={() => setChoice(null)}>
                <RotateCcw />
                重试
              </button>
            )}
            <button
              className="primary"
              onClick={() =>
                index < lessons.length - 1
                  ? go(index + 1)
                  : remaining >= 0
                    ? go(remaining)
                    : play()
              }
            >
              {index < lessons.length - 1
                ? "下一课"
                : remaining >= 0
                  ? "继续未完成课程"
                  : "完成 · 上桌练习"}
              <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
