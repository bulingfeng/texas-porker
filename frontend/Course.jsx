import React, { useState, useRef } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  GraduationCap,
  RotateCcw,
} from "lucide-react";
import { rounds, pot } from "./game.js";
import { riverChoices } from "./river-choice.js";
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
  [
    "弃牌",
    "放弃这一手，不再投入筹码。之前投入的筹码留在底池里，你也失去了赢得底池的机会。",
  ],
  [
    "过牌",
    "当前无需再投入筹码，轮到下一位行动。后面若有人下注，你还要再选一次。",
  ],
  [
    "跟注 50",
    "对手加到 60，你已出 10。再补 50 就跟上了。如果后面还有人加注，你仍要再决定。",
  ],
  [
    "下注 40",
    "本轮还没人下注。你率先下注 40 分，想继续的对手需要跟注、加注或全下。",
  ],
  [
    "加注到 100",
    "你已投入 10 分，对手从 20 分加注到 60 分，加了 40 分。你要再次加注，通常至少也要加 40 分。输入 100，表示本轮累计投入 100 分，这次再扣 90 分。",
  ],
  [
    "全下",
    "一次投入全部剩余积分。即使筹码不够跟注，也能全下，之后不用再操作。你只争自己参与的那部分，详见「一手能赚多少」。",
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
            胜过他的 Q。你赢得底池里的 300 分，扣除投入的 120 分，净赚 180
            分。小林还剩 1,880，小周还剩 1,940。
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
              "过牌也合理。这手牌过牌能净赢 120 分。再试试下注 60，看看小林愿意跟注时你能多赢多少。",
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
                  : "打平，盈亏为 0"}{" "}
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
        离开真人房后再次入座，积分从 2,000 分重新算起。单人训练的每一手都从
        2,000 分开始。你可以在「数据分析」中查看历史净赢筹码。
      </p>
    </>
  );
}
function RiverChoice({ Cards }) {
  const [outcomes] = useState(riverChoices);
  const [scenario, setScenario] = useState(0);
  const [move, setMove] = useState(0);
  const { check, bet } = outcomes[scenario];
  const game = move ? bet : check;
  return (
    <>
      <dl className="course-roles">
        <div>
          <dt>可以过牌</dt>
          <dd>
            你的牌有机会赢，但你觉得比你弱的牌很少会跟注。过牌能控制底池大小。如果后面还有人没行动，他们仍能下注，到时你还要再选。
          </dd>
        </div>
        <div>
          <dt>想看下一张</dt>
          <dd>
            比如转牌时，你手里两张红心，桌上也有两张红心，还差一张就能凑成同花。如果前面的人都过牌了，你又是最后一个行动的人，过牌就能免费等河牌。
          </dd>
        </div>
        <div>
          <dt>考虑下注</dt>
          <dd>
            先问自己，哪些比我弱的牌愿意跟？如果想得出几种，而且你很可能领先，可以下注争取多赢一些。
          </dd>
        </div>
      </dl>
      <p>
        还有一种下注叫诈唬，目的是让更强的牌弃牌。如果对手跟注，你可能多亏这笔积分。刚开始练习时，想不清下注的目的，可以先过牌。
      </p>
      <h3>同一手河牌，两种选择</h3>
      <p>
        最后一张公共牌已经发完。三人各投入了 60 分，底池共 180
        分。小林和小周都过牌了，你拿着一对 K，最后行动。你过牌就直接摊牌。
      </p>
      <Board Cards={Cards} cards={check.board} hole={check.p[0].cards} />
      <Tabs
        label="你的决定"
        items={["过牌", "下注 60"]}
        value={move}
        set={setMove}
      />
      <p>
        如果你下注，假设小周会弃牌。换一种小林的反应，看看结果。真实对局中你看不到对手的底牌。
      </p>
      <Tabs
        label="小林面对下注时"
        items={["弱牌跟注", "弱牌弃牌", "强牌跟注"]}
        value={scenario}
        set={setScenario}
      />
      <div aria-live="polite">
        <Figures
          rows={[
            ["你共投入", game.p[0].total],
            ["你收回", game.p[0].total + game.net],
            ["本手盈亏", signed(game.net)],
          ]}
        />
        <div className="course-explain">
          <b>
            过牌 {signed(check.net)} 分　下注 {signed(bet.net)} 分
          </b>
          <br />
          {
            [
              "小林拿 K 和 Q，和你一样是一对 K。你的 A 比他的 Q 大。如果他愿意跟注，你下注就能多赢 60 分。",
              "小林还是拿 K 和 Q，但这次不愿跟注。两人都弃牌，你多投的 60 分回到自己手里，两种选择赚得一样多。",
              "小林手里有两张 8，加上桌上的 8，三条胜过你的一对。过牌只损失之前投入的 60 分，如果你下注而他跟注，你就会多亏 60 分。",
            ][scenario]
          }
        </div>
      </div>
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
                D
                是庄家按钮，每手结束后顺时针移动一位。房主负责创建房间并点击「开始发牌」，系统负责发牌。坐在庄位没有额外奖励。
              </dd>
            </div>
            <div>
              <dt>小盲 · 10</dt>
              <dd>
                三人及以上时，庄位顺时针方向的下一位先投入 10
                分。因为看牌前就要下注，所以叫盲注。
              </dd>
            </div>
            <div>
              <dt>大盲 · 20</dt>
              <dd>
                小盲的下一位投入 20 分。若无人加注，小盲只需再投入 10
                分就能跟注。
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
            跟注就是补足差额。过牌时不用再投入筹码，轮到下一位行动。双人桌上 D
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
            如果还有多人留在牌局中，通常要等所有能行动的玩家都做完选择并跟齐下注，这一轮才结束。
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
            这些按钮会随牌局变化。「跟注」显示这次还要投入多少分，「加注到」显示加注后本轮累计投入多少分。
          </p>
        </>
      );
    case "check-or-bet":
      return <RiverChoice Cards={Cards} />;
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
            　{examples[i][2]}
            {examples[i][0] === "顺子" &&
              "A、2、3、4、5 是最小的顺子，10、J、Q、K、A 是最大的顺子。"}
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
                "你们的顺子都以 A 为最大牌。2 和 8 都不在最佳五张牌中，所以两人平分底池。",
                "公共牌已经是最大的同花顺。两人都只能用这五张牌，手里的对子再大也只能平分底池。",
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
              选择「和机器人玩」后，第一手从翻牌阶段开始。你拿 A、K，公共牌有
              K，对手下注 80。跟注要补
              80，弃牌就退出这手。「下一手」从发底牌开始。未配置模型时可留在课程反复练习。
            </dd>
          </div>
          <div>
            <dt>和朋友玩</dt>
            <dd>
              选「真人玩」，填昵称，按需设密码，确认后点「邀请好友」。请分别发送邀请链接和房间密码。至少两人入座后，房主点「开始发牌」。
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
  const [choices, choose] = useState([]);
  const [attempt, retry] = useState(0);
  const [temporary, warn] = useState(false);
  const heading = useRef(null);
  const { passed, current } = progress;
  const index = ids.indexOf(current),
    l = lessons[index];
  const questions = l.followUp ? [l, l.followUp] : [l];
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
    choose([]);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      document
        .querySelector(".syllabus .selected")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      window.scrollTo(0, 0);
    });
  }
  function answer(n, i) {
    const nextChoices = [...choices];
    nextChoices[n] = i;
    choose(nextChoices);
    if (
      questions.every((q, j) => q.answer === nextChoices[j]) &&
      !passed.includes(current)
    )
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
          <Demo key={current + attempt} id={current} Cards={Cards} />
          <div className="course-quiz">
            <div className="course-kicker">
              轮到你判断{l.followUp && " · 两题都答对即可完成"}
            </div>
            {questions.map((q, n) => {
              const choice = choices[n];
              const correct = choice === q.answer;
              return (
                <div key={q.q} role="group" aria-label={"练习题 " + (n + 1)}>
                  <h3>{q.q}</h3>
                  <div className="answers">
                    {q.options.map((item, i) => (
                      <button
                        key={item}
                        className={
                          choice === i ? (correct ? "right" : "wrong") : ""
                        }
                        aria-pressed={choice === i}
                        onClick={() => answer(n, i)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  {choice !== undefined && (
                    <div
                      role="status"
                      className={"feedback " + (correct ? "right" : "wrong")}
                    >
                      <b>{correct ? "答对了！" : "再想一想。"}</b>
                      {q.why}
                    </div>
                  )}
                </div>
              );
            })}
            {!missing && questions.every((q, n) => choices[n] === q.answer) && (
              <p>基础课已完成。可以上桌试一手，或再看看「跟注值不值」。</p>
            )}
            {temporary && <p>当前浏览器无法保存进度，仍可继续练习。</p>}
          </div>
          <div className="learn-actions">
            <button disabled={!index} onClick={() => go(ids[index - 1])}>
              上一课
            </button>
            {choices.length > 0 && (
              <button
                onClick={() => {
                  choose([]);
                  if (l.followUp) retry(attempt + 1);
                }}
              >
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
