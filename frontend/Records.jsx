import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowLeft,
  Check,
  ArrowRight,
} from "lucide-react";
import { blindLabel } from "./BlindPicker.jsx";
import { dayKey, handDay } from "./review";
import { start, act } from "./game";

function examples() {
  return Array.from({ length: 12 }, (_, k) => {
    const date = new Date();
    date.setDate(date.getDate() - Math.floor(k / 3));
    date.setMinutes(date.getMinutes() - k * 3);
    let h = start(12 - k, [1, null, null, null, null]);
    while (!h.result) {
      const bet =
        h.turn && !h.high
          ? k % 2
            ? Math.min(320, 40 * (h.street + 1))
            : 40
          : h.high;
      h = act(h, bet);
    }
    return { ...h, endedAt: +date, time: date.toLocaleString("zh-CN") };
  });
}

function Coach({ hands, Cards, show, back, sample }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const [results, setResults] = useState([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const worker = new Worker(new URL("./coach.worker.js", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => setResults((prev) => [...prev, data]);
    worker.onerror = () => setFailed(true);
    worker.postMessage(
      hands.map(({ id, demo, logs, p }) => ({
        id,
        demo,
        logs,
        p: p.map(({ level, cards }, i) => (i ? { level } : { cards })),
      })),
    );
    return () => worker.terminate();
  }, [hands]);
  const counts = {};
  results.forEach((r) =>
    new Set(r.notes.map((n) => n.tag).filter(Boolean)).forEach(
      (t) => (counts[t] = (counts[t] || 0) + 1),
    ),
  );
  const patterns = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return (
    <div className="report">
      <button onClick={back}>
        <ArrowLeft />
        返回已选牌局
      </button>
      <h2>
        <Sparkles />
        {sample ? "示例 · " : ""}AI 复盘 · {hands.length} 手
      </h2>
      <section className="summary">
        <h3>
          {failed
            ? "分析中断，请返回重试"
            : results.length < hands.length
              ? "正在模拟 " + results.length + " / " + hands.length
              : patterns.length
                ? "优先回看这些决策"
                : "未发现明显风险，建议回看下注理由"}
        </h3>
        <div>
          {patterns.map(([tag, n]) => (
            <b key={tag}>
              {tag} · {n} 手
            </b>
          ))}
        </div>
        <p>
          本地蒙特卡洛教练按行动时可见的牌，对每次跟注或面对下注弃牌的决策模拟
          600
          次。假设剩余对手随机持牌并摊牌，未计后续下注。提示仅供复盘，不能单凭输赢判断对错。
        </p>
      </section>
      {results.map(({ id, notes }, i) => {
        const hand = hands[i];
        const key = notes.reduce(
          (best, n) =>
            !best || n.priority > best.priority || (!best.priority && n.math)
              ? n
              : best,
          null,
        );
        const render = (n, j) => (
          <div className="decision" key={j}>
            <h4>
              {n.title} {n.tag && <em>{n.tag}</em>}
            </h4>
            <span>{n.context}</span> <Cards cards={n.board} />
            {n.math && <p className="math">{n.math}</p>}
            <p>{n.tip}</p>
          </div>
        );
        return (
          <section key={id}>
            <div className="rec-flex">
              <strong>第 {id} 手<small> · {blindLabel(hand.bigBlind)}</small></strong>
              <Cards cards={hand.p[0].cards} />
              <div className="spacer" />
              <button onClick={() => show(hand)}>
                行动记录 <ChevronRight />
              </button>
            </div>
            {key ? render(key) : <p>没有可评估的自主行动。</p>}
            {notes.length > 1 && (
              <details>
                <summary>查看其余 {notes.length - 1} 次决策</summary>
                {notes.filter((n) => n !== key).map(render)}
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

function DateFilter({ children, filtered }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!anchor.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="date-filter" ref={anchor}>
      <button
        className={"date-trigger" + (open || filtered ? " selected" : "")}
        ref={trigger}
        title="牌局日期"
        aria-label="牌局日期"
        aria-expanded={open}
        aria-controls={open ? "record-calendar" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <CalendarDays />
        <span>筛选日期</span>
      </button>
      {open && (
        <section
          id="record-calendar"
          className="calendar"
          aria-label="牌局日期"
        >
          {children}
        </section>
      )}
    </div>
  );
}

export default function Analysis({ children, ...props }) {
  const [tab, setTab] = useState(0);
  const tabs = ["数据概览", "牌局记录"];
  return (
    <>
      <div className="analysis-head">
        <h2>数据分析</h2>
        <div className="analysis-tabs" role="tablist" aria-label="数据分析">
          {tabs.map((title, i) => (
            <button
              key={title}
              role="tab"
              id={"analysis-tab-" + i}
              aria-controls="analysis-panel"
              aria-selected={tab === i}
              tabIndex={tab === i ? 0 : -1}
              onClick={() => setTab(i)}
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - i;
                setTab(next);
                document.getElementById("analysis-tab-" + next).focus();
              }}
            >
              {title}
            </button>
          ))}
        </div>
      </div>
      <div
        role="tabpanel"
        id="analysis-panel"
        aria-labelledby={"analysis-tab-" + tab}
      >
        {tab === 0 ? children : <Records {...props} />}
      </div>
    </>
  );
}

function Records({ history, show, Cards }) {
  const now = dayKey(new Date());
  const [month, setMonth] = useState(now.slice(0, 7));
  const [range, setRange] = useState(["", ""]);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(5);
  const [selected, setSelected] = useState([]);
  const [batch, setBatch] = useState(null);
  const [sample, setSample] = useState(null);
  const data = sample || history;
  const [from, to] = range;
  const counts = useMemo(() => {
    const c = {};
    data.forEach((h) => {
      let d = handDay(h);
      c[d] = (c[d] || 0) + 1;
    });
    return c;
  }, [data]);
  const filtered = data.filter(
    (h) => !from || (handDay(h) >= from && handDay(h) <= (to || from)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const rows = filtered.slice((page - 1) * size, page * size);
  const all = rows.length > 0 && rows.every((h) => selected.includes(h.id));
  function change(a = "", b = "") {
    setRange([a, b]);
    setPage(1);
    setSelected([]);
    if (a) setMonth(a.slice(0, 7));
  }
  function pick(d) {
    if (!from || to) change(d);
    else change(...[from, d].sort());
  }
  const [y, m] = month.split("-").map(Number);
  const shift = (delta) =>
    setMonth(dayKey(new Date(y, m - 1 + delta, 1)).slice(0, 7));
  const week = new Date();
  week.setDate(week.getDate() - 6);
  if (batch)
    return (
      <Coach
        hands={batch}
        back={() => setBatch(null)}
        {...{ Cards, show, sample }}
      />
    );
  return (
    <>
      <div className="rec-flex rec-title">
        <b>共 {filtered.length} 手</b>
        <div className="spacer" />
        <button
          onClick={() => {
            setSample(sample ? null : examples());
            change();
          }}
        >
          {sample ? "返回我的记录" : "体验示例牌局"}
        </button>
        <DateFilter filtered={!!from}>
          <div className="rec-flex shortcuts">
            {["全部", "今天", "近 7 天"].map((s, i) => (
              <button
                key={s}
                className={
                  (!i && !from) ||
                  (i === 1 && from === now && to === now) ||
                  (i === 2 && from === dayKey(week) && to === now)
                    ? "selected"
                    : ""
                }
                onClick={() =>
                  i ? change(i === 1 ? now : dayKey(week), now) : change()
                }
              >
                {s}
              </button>
            ))}
          </div>
          <div className="rec-flex month">
            <button aria-label="上个月" onClick={() => shift(-1)}>
              <ChevronLeft />
            </button>
            <b>
              {y} 年 {m} 月
            </b>
            <button aria-label="下个月" onClick={() => shift(1)}>
              <ChevronRight />
            </button>
          </div>
          <div className="days">
            {[..."一二三四五六日"].map((v) => (
              <span key={v}>{v}</span>
            ))}
            {Array.from(
              { length: (new Date(y, m - 1, 1).getDay() + 6) % 7 },
              (_, i) => (
                <span key={i} />
              ),
            )}
            {Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
              const d = month + "-" + String(i + 1).padStart(2, "0");
              return (
                <button
                  key={d}
                  aria-label={d + "，" + (counts[d] || 0) + " 手"}
                  title={(counts[d] || 0) + " 手"}
                  onClick={() => pick(d)}
                  className={
                    (d === from || d === to
                      ? "endpoint"
                      : d > from && d < to
                        ? "between"
                        : "") +
                    (counts[d] ? " played" : "") +
                    (d === now ? " today" : "")
                  }
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <p>蓝点表示有牌局。再选一天可筛选区间，更改日期会清空勾选。</p>
        </DateFilter>
      </div>
      {sample && (
        <p className="sample-note">
          当前为模拟示例，仅供体验，不计入个人数据。
        </p>
      )}
      <div className="records">
        <div className="rec-list">
          <div className="rec-flex">
            <b>
              {from || "全部日期"}
              {to && to !== from ? " 至 " + to : ""}
            </b>
          </div>
          <div className="rec-flex selection">
            <label>
              <input
                type="checkbox"
                disabled={!rows.length}
                checked={all}
                onChange={() =>
                  setSelected(
                    all
                      ? selected.filter((id) => !rows.some((h) => h.id === id))
                      : [...new Set([...selected, ...rows.map((h) => h.id)])],
                  )
                }
              />
              本页
            </label>
            <button
              disabled={!filtered.length}
              onClick={() => setSelected(filtered.map((h) => h.id))}
            >
              全选范围
            </button>
            <button disabled={!selected.length} onClick={() => setSelected([])}>
              清空
            </button>
            <div className="spacer" />
            <button
              className="primary"
              disabled={!selected.length}
              onClick={() =>
                setBatch(filtered.filter((h) => selected.includes(h.id)))
              }
            >
              <Sparkles />
              AI 分析 ({selected.length})
            </button>
          </div>
          {!rows.length && (
            <div className="blank">
              <CalendarDays />
              <h3>{data.length ? "所选日期没有牌局" : "暂无已完成的牌局"}</h3>
              <button
                onClick={() => (data.length ? change() : setSample(examples()))}
              >
                {data.length ? "查看全部日期" : "体验 12 手示例"}
                <ArrowRight />
              </button>
            </div>
          )}
          {rows.map((h) => (
            <div
              key={h.id}
              className={
                "rec-flex hand-row " + (selected.includes(h.id) ? "chosen" : "")
              }
            >
              <input
                type="checkbox"
                aria-label={"选择第 " + h.id + " 手"}
                checked={selected.includes(h.id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, h.id]
                      : selected.filter((v) => v !== h.id),
                  )
                }
              />
              <button onClick={() => show(h)}>
                <span>
                  第 {h.id} 手{h.demo ? " · 示例" : ""}
                  <small>盲注 {blindLabel(h.bigBlind)}</small>
                  <small>{h.time}</small>
                </span>
                <Cards cards={h.p[0].cards} />
                <div className="spacer" />
                <strong className={h.net < 0 ? "red" : ""}>
                  {h.net > 0 ? "+" : ""}
                  {h.net}
                </strong>
                <ChevronRight />
              </button>
            </div>
          ))}
          <div className="rec-flex pager">
            <select
              aria-label="每页手数"
              value={size}
              onChange={(e) => {
                setSize(+e.target.value);
                setPage(1);
              }}
            >
              {[5, 10, 20].map((n) => (
                <option key={n} value={n}>
                  {n} 手 / 页
                </option>
              ))}
            </select>
            <div className="spacer" />
            <button
              aria-label="上一页"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page} / {pages}
            <button
              aria-label="下一页"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
