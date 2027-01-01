import React, { useState, useRef } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  GraduationCap,
  RotateCcw,
} from "lucide-react";
import { rounds, pot } from "./game.js";
import PositionLab from "./PositionLab";
import {
  cases,
  examples,
  guidedHand,
  lessons,
  readProgress,
  script,
} from "./course-content.js";

const fmt = (n) => n.toLocaleString("en-US");
const signed = (n) => (n > 0 ? "+" : "") + fmt(n);
const ids = lessons.map((l) => l.id);
const names = ["你", "小林", "小周"];
const stages = [
  "每人拿两张底牌。你有黑桃 A 和黑桃 K。先决定要不要跟上盲注。",
  "一次亮出三张。红心 K 配上手里的黑桃 K，你现在有一对 K。",
  "再亮出一张 2。你还是一对 K。大家又有一次行动机会。",
  "最后亮出 7。这轮结束，仍然在场的人就摊牌。",
];
const actions = [
  ["弃牌", "放弃这手，不再出分。之前投入的分留在底池，你也不能再争它。"],
  ["过牌", "现在不用补分，把行动交给下一位。后面若有人下注，你还要再选一次。"],
  [
    "跟注 50",
    "对手加到 60，你已出 10。再补 50 就跟上了。如果后面还有人加注，你仍要再决定。",
  ],
  [
    "下注 40",
    "本轮还没人出分。你第一个出 40，想留下的对手得跟上、加注或用剩余积分全下。",
  ],
  [
    "加注到 100",
    "本轮最高是 60，你已出 10。输入 100 代表本轮一共出 100，这次扣 90。若最高从 20 涨到 60，上次涨了 40，最低就加到 100。",
  ],
  [
    "全下",
    "把剩下的积分一次投入。筹码不够跟满也能全下，之后不用再操作。你只争自己参与的那部分，详见「一手能赚多少」。",
  ],
];

function Tabs({ items, value, set, label }) {
  return (
    <div className="course-tabs" role="group" aria-label={label}>
      {items.map((item, i) => (
        <button key={item} aria-pressed={i === value} onClick={() => set(i)}>
          {item}
        </button>
      ))}
    </div>
  );
}
function Figures({ rows }) {
  return (
    <div className="course-figures">
      {rows.map(([key, value]) => (
        <div key={key}>
          <span>{key}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
function Board({ Cards, cards, opponent, hole = ["As", "Ks"] }) {
  return (
    <div className="practice">
      <div>
        公共牌
        <Cards cards={Array.from({ length: 5 }, (_, i) => cards[i])} />
      </div>
      <div>
        你的底牌
        <Cards cards={hole} />
      </div>
      {opponent && (
        <div>
          对手底牌
          <Cards cards={opponent} />
        </div>
      )}
    </div>
  );
}

function Hand({ Cards }) {
  const [frames] = useState(guidedHand);
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState("");
  function set(next) {
    setHint("");
    setStep(next);
  }
  const g = frames[step],
    turn = script[step],
    hero = g.p[0];
  const action = frames[step + 1]?.logs[g.logs.length];
  const label =
    action &&
    (action.a === "跟注" || action.a === "下注"
      ? action.a + " " + action.b
      : action.a);
  return (
    <div className="walkthrough">
      <div className="course-phase">
        <b>
          {g.result ? "摊牌" : rounds[g.street]} · {step + 1} / {frames.length}
        </b>
        <button onClick={() => set(0)} disabled={!step}>
          <RotateCcw />
          重新发牌
        </button>
      </div>
      <Board
        Cards={Cards}
        cards={g.board}
        hole={hero.cards}
        opponent={g.show && g.p[1].cards}
      />
      <Figures
        rows={[
          [g.result ? "分配前底池" : "底池", pot(g)],
          ["你已投入", hero.total],
          ["你的余额", fmt(hero.money)],
        ]}
      />
      <div className="course-explain" aria-live="polite">
        {turn ? (
          <>
            <b>轮到{names[g.turn]}</b>　{turn[2]}
          </>
        ) : (
          <>
            <b>你赢了这一手！</b> 小周已弃牌。你和小林都是一对 K，你的 A
            胜过他的 Q。底池 300 全部分给你，扣除投入 120，净赚 180。小林还剩
            1,880，小周还剩 1,940。
          </>
        )}
      </div>
      {g.turn === 0 && (
        <div className="course-tabs" role="group" aria-label="练习你的选择">
          {[
            [
              "弃牌",
              "这样会放弃争夺底池的机会，已出的 " +
                hero.total +
                " 分也不会退回。想看完整结算，再选一次。",
            ],
            [
              g.high ? "跟注 " + (g.high - hero.bet) : "过牌",
              "过牌可以免费摊牌。这个示例要练习主动下注，请试试下注 60。",
            ],
            [
              g.high ? "加注到 " + (g.high + g.min) : "下注 60",
              "这是允许的动作，但会让其他人重新决定是否跟上。按这一步的练习目标再选一次。",
            ],
          ].map(([text, reason]) => (
            <button
              key={text}
              onClick={() => (text === label ? set(step + 1) : setHint(reason))}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {hint && <p role="status">{hint}</p>}
      <div className="course-phase">
        <button disabled={!step} onClick={() => set(step - 1)}>
          上一步
        </button>
        {turn && g.turn !== 0 && (
          <button className="course-do" onClick={() => set(step + 1)}>
            {g.turn ? names[g.turn] + " · " : ""}
            {label}
            <ArrowRight />
          </button>
        )}
      </div>
    </div>
  );
}

function Session() {
  const [added, setAdded] = useState("1000"),
    [end, setEnd] = useState("3120");
  const valid = [end, added].every((s) => /^\d{1,12}$/.test(s));
  const net = Number(end) - 2000 - Number(added);
  return (
    <>
      <div className="course-ledger">
        {[
          ["入房", 2000, 0],
          ["第一手 · 赢 180", 2180, 180],
          ["第二手 · 输 60", 2120, 120],
          ["模拟补分 1,000", 3120, 120],
        ].map(([event, balance, profit]) => (
          <div key={event}>
            <span>{event}</span>
            <b>剩 {fmt(balance)}</b>
            <span>盈亏 {signed(profit)}</span>
          </div>
        ))}
      </div>
      <h3>换成你的分数算一算</h3>
      <p>等这手结算后，填「我的积分」里的两个数。没有购买就填 0。</p>
      <div className="course-inputs">
        {[
          ["结算余额", end, setEnd],
          ["累计购买", added, setAdded],
        ].map(([label, value, change]) => (
          <label key={label}>
            {label}
            <input
              inputMode="numeric"
              maxLength={12}
              value={value}
              onChange={(e) => change(e.target.value)}
            />
          </label>
        ))}
      </div>
      <div role="status" className="course-explain">
        {valid ? (
          <>
            <b>
              本局
              {net > 0
                ? "净赚 " + fmt(net)
                : net < 0
                  ? "净亏 " + fmt(-net)
                  : "打平 0"}{" "}
              分
            </b>
            <br />
            {fmt(+end)} − 入房 2,000 − 补分 {fmt(+added)} = {signed(net)}
          </>
        ) : (
          "请填写 0 或正整数，不用输入逗号。"
        )}
      </div>
      <p>
        离开真人房后重新入座，从 2,000 分重新算。单人训练每手重新给 2,000
        分，可以去「数据分析」看历史净赢筹码。
      </p>
    </>
  );
}
function Demo({ id, Cards }) {
  const [i, set] = useState(0);
  const tabs = (label, items) => <Tabs {...{ label, items, set }} value={i} />;
  switch (id) {
    case "blind":
      return (
        <>
          <dl className="course-roles">
            <div>
              <dt>D · 庄位</dt>
              <dd>
                标记每手轮换的位置，下一手顺时针移一位。房主创建房间、点发牌，系统负责发牌，庄位没有额外奖励。
              </dd>
            </div>
            <div>
              <dt>小盲 · 10</dt>
              <dd>
                三人以上时，庄位顺时针下一位先放
                10。叫“盲”，因为还没看牌就要出。
              </dd>
            </div>
            <div>
              <dt>大盲 · 20</dt>
              <dd>
                小盲的下一位放 20，定下开局要跟到的数。没人加价时，小盲只差 10。
              </dd>
            </div>
          </dl>
          <PositionLab />
        </>
      );
    case "order":
      return (
        <>
          <p>
            跟注就是补到同样多，过牌就是不用再出分、把机会交给下一位。双人桌上 D
            同时是小盲。
          </p>
          <PositionLab order />
        </>
      );
    case "cards":
      return (
        <>
          {tabs("发牌阶段", rounds.slice(0, 4))}
          <Board
            Cards={Cards}
            cards={["Kh", "8s", "4c", "2d", "7h"].slice(0, [0, 3, 4, 5][i])}
          />
          <p>
            {stages[i]}{" "}
            每轮要等所有还能行动的人都做完选择、出分跟齐，才会往下走。
          </p>
        </>
      );
    case "actions":
      return (
        <>
          {tabs(
            "操作示例",
            actions.map((a) => a[0]),
          )}
          <div className="course-explain">
            <b>{actions[i][0]}</b>　{actions[i][1]}
          </div>
          <p>
            这些是不同情景的按钮。牌桌上只会出现当时可选的动作。「跟注」显示这次要补的分，「加注到」显示本轮累计要出的分。
          </p>
        </>
      );
    case "ranks":
      return (
        <>
          {tabs(
            "从强到弱",
            examples.map(([name], n) => n + 1 + " " + name),
          )}
          <div className="practice">
            <div>
              <Cards cards={examples[i][1].split(" ")} />
            </div>
          </div>
          <p>
            <b>
              第 {i + 1} 名 · {examples[i][0]}
            </b>
            　{examples[i][2]} A、2、3、4、5 是最小顺子；10、J、Q、K、A
            是最大顺子。
          </p>
        </>
      );
    case "show":
      return (
        <>
          {tabs("比较最佳五张", ["比踢脚牌", "两人平分", "只用公共牌"])}
          <Board
            Cards={Cards}
            cards={["Kh 8s 4c 2d 7h", "9c Td Jh Qs Kd", "As Ks Qs Js Ts"][
              i
            ].split(" ")}
            hole={["As Ks", "As 2d", "7c 7h"][i].split(" ")}
            opponent={["Kd Qc", "Ah 8h", "Ad Ac"][i].split(" ")}
          />
          <p>
            {
              [
                "你是 K、K、A、8、7，对手是 K、K、Q、8、7。比到 A 和 Q 就分出了胜负，你赢。",
                "你们都是 A 高顺子，2 和 8 都不在最佳五张里，同一个底池平分。",
                "公共牌已经是最大的同花顺。谁都无法改进，手里的对子再大也只能平分。",
              ][i]
            }
          </p>
        </>
      );
    case "hand":
      return <Hand Cards={Cards} />;
    case "payout": {
      const [, start, spent, pool, won, desc] = cases[i];
      return (
        <>
          {tabs(
            "结算情景",
            cases.map((row) => row[0]),
          )}
          <p>{desc}</p>
          <Figures
            rows={[
              ["整桌底池", fmt(pool)],
              ["你分到", fmt(won)],
              ["本手盈亏", signed(won - spent)],
            ]}
          />
          <div className="course-explain">
            <b>本手盈亏</b>　{fmt(won)} − 投入 {fmt(spent)} ={" "}
            {signed(won - spent)}
            <br />
            <b>剩余积分</b>　{fmt(start)} − {fmt(spent)} + {fmt(won)} ={" "}
            <strong>{fmt(start - spent + won)}</strong>
          </div>
          <p>
            结算时看到名字后的「+300」是分到的总数。真人桌看「本手盈亏」才知道这手净赚或净亏多少。
          </p>
        </>
      );
    }
    case "session":
      return <Session />;
    case "ready":
      return (
        <dl className="course-roles">
          <div>
            <dt>先练一手</dt>
            <dd>
              「和机器人玩」从示例翻牌开始。你拿 A、K，公共牌有 K，对手下注
              80。跟注要补
              80，弃牌就退出这手。「下一手」从发底牌开始。未配置模型时可留在课程反复练习。
            </dd>
          </div>
          <div>
            <dt>和朋友玩</dt>
            <dd>
              选「真人玩」，填昵称，按需设密码，确认后点「邀请好友」。把链接和密码分开发。至少两人入座后，房主点「开始发牌」。
            </dd>
          </div>
          <div>
            <dt>看清输赢</dt>
            <dd>
              每手结束看「本手盈亏」，离开前点「本局盈亏」。输光后可在结算页模拟补分或离开。无需付款，也不会兑换现金。
            </dd>
          </div>
        </dl>
      );
    case "odds":
      return (
        <Figures
          rows={[
            ["现在的底池", 320],
            ["要补的分", 80],
            ["跟注后底池", 400],
          ]}
        />
      );
  }
}

export default function Course({ Cards, play, user, standalone = false }) {
  const key = "pocketCourseV2:" + user.id;
  const [progress, update] = useState(() => {
    try {
      return readProgress(localStorage.getItem(key), ids);
    } catch {
      return readProgress(null, ids);
    }
  });
  const [choice, choose] = useState(null);
  const [temporary, warn] = useState(false);
  const heading = useRef(null);
  const { passed, current } = progress;
  const index = ids.indexOf(current),
    l = lessons[index];
  const correct = choice === l.answer;
  const missing = ids.slice(0, -1).find((id) => !passed.includes(id));
  function save(value) {
    update(value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      warn(true);
    }
  }
  function go(id) {
    save({ ...progress, current: id });
    choose(null);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      document
        .querySelector(".syllabus .selected")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      window.scrollTo(0, 0);
    });
  }
  function answer(i) {
    choose(i);
    if (i === l.answer && !passed.includes(current))
      save({ ...progress, passed: [...passed, current] });
  }
  const lastBasic = index === lessons.length - 2;
  const next =
    lastBasic || index === lessons.length - 1 ? missing : ids[index + 1];
  return (
    <div className="course">
      <div className="course-head">
        <h2>课程教学</h2>
        <button className="primary" onClick={play}>
          {standalone ? "返回选择玩法" : "返回牌桌"} <ArrowRight />
        </button>
      </div>
      <div className="course-grid">
        <section className="syllabus" aria-label="课程目录">
          <h3>
            <GraduationCap /> 新手入门 <span className="spacer" />
            {passed.length} / {lessons.length}
          </h3>
          <progress
            aria-label="课程进度"
            value={passed.length}
            max={lessons.length}
          />
          <div>
            {lessons.map((item, i) => (
              <button
                key={item.id}
                className={i === index ? "selected" : ""}
                aria-current={i === index ? "step" : undefined}
                onClick={() => go(item.id)}
              >
                <b>
                  {passed.includes(item.id) ? (
                    <Check aria-label="已完成" />
                  ) : (
                    i + 1
                  )}
                </b>
                {item.title}
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
        <div className="lesson">
          <div className="course-kicker">
            第 {index + 1} 课　·　{l.title}
          </div>
          <h2 ref={heading} tabIndex={-1}>
            {l.heading}
          </h2>
          <p>{l.text}</p>
          <Demo key={current} id={current} Cards={Cards} />
          <div className="course-quiz">
            <div className="course-kicker">轮到你判断</div>
            <h3>{l.q}</h3>
            <div className="answers">
              {l.options.map((item, i) => (
                <button
                  key={item}
                  className={choice === i ? (correct ? "right" : "wrong") : ""}
                  aria-pressed={choice === i}
                  onClick={() => answer(i)}
                >
                  {item}
                </button>
              ))}
            </div>
            {choice !== null && (
              <div
                role="status"
                className={"feedback " + (correct ? "right" : "wrong")}
              >
                <b>{correct ? "答对了！" : "再想一想。"}</b>
                {l.why}
                {correct && !missing && (
                  <div>
                    基础课已完成。可以上桌试一手，或再看看「跟注值不值」。
                  </div>
                )}
              </div>
            )}
            {temporary && <p>当前浏览器无法保存进度，仍可继续练习。</p>}
          </div>
          <div className="learn-actions">
            <button disabled={!index} onClick={() => go(ids[index - 1])}>
              上一课
            </button>
            {choice !== null && (
              <button onClick={() => choose(null)}>
                <RotateCcw />
                重试
              </button>
            )}
            <button
              className="primary"
              onClick={() =>
                next === current
                  ? document.querySelector(".answers button")?.focus()
                  : next
                    ? go(next)
                    : play()
              }
            >
              {next === current
                ? "先答本题"
                : next
                  ? lastBasic || index === lessons.length - 1
                    ? "继续基础课"
                    : "下一课"
                  : standalone
                    ? "选择玩法"
                    : "返回牌桌"}
              <ArrowRight />
            </button>
          </div>
          {lastBasic && (
            <button className="course-extra" onClick={() => go("odds")}>
              选学 · 跟注值不值 <ChevronRight />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
