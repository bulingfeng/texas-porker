import {issuer} from './invites.mjs'
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { lessons } from "../frontend/course-content.js";

const data = await mkdtemp(join(tmpdir(), "course-"));
const server = spawn(process.execPath, ["server.js"], {
  cwd: "frontend",
  env: {
    ...process.env,
    PORT: "0",
    POCKETLAB_DATA: data,
    ROOM_HOST: "127.0.0.1",
    ROOM_PUBLIC_URL: "",
  },
});
let browser;
try {
  const [line] = await once(server.stdout, "data", {
    signal: AbortSignal.timeout(10000),
  });
  const origin = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const issue = await issuer(origin, data);
  const register = async (name) => {
    await p.goto(origin);
    await p.getByText("立即注册").click();
    await p.getByPlaceholder("例如 Alice").fill(name);
    await p.getByPlaceholder("设置登录密码").fill(randomUUID());
    await p.getByLabel("注册邀请码").fill(await issue());
    await p.getByText("注册并登录").click();
  };
  const open = () => p.locator(".course-entry").click();
  const select = (i) => p.locator(".syllabus button").nth(i).click();
  await register("Starter");
  await open();
  await p.locator(".pl-deal").click();
  await p.getByRole("button", { name: "2 人" }).click();
  await p.getByText(/双人桌的庄家兼小盲/).waitFor();
  for (const width of [1440, 878, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    for (const [i, l] of lessons.entries()) {
      await select(i);
      await p.getByRole("heading", { name: l.heading, exact: true }).waitFor();
      if (l.id === "order")
        await p.getByRole("button", { name: "6 人" }).click();
      const actual = await p.evaluate(
        () => document.documentElement.scrollWidth,
      );
      assert.equal(actual, width, l.id + " " + width + " → " + actual);
      if (width !== 390) continue;
      if (l.id === "check-or-bet") {
        const decision = p.getByRole("group", { name: "你的决定" });
        const opponent = p.getByRole("group", { name: "小林面对下注时" });
        const results = p.locator(".course-figures b").last();
        for (const [response, check, bet] of [
          ["弱牌跟注", "+120", "+180"],
          ["弱牌弃牌", "+120", "+120"],
          ["强牌跟注", "-60", "-120"],
        ]) {
          await opponent.getByText(response).click();
          await decision.getByText("过牌", { exact: true }).click();
          assert.equal(await results.innerText(), check);
          await decision.getByText("下注 60").click();
          assert.equal(await results.innerText(), bet);
        }
      }
      if (l.id === "hand") {
        const picks = { 0: "跟注 20", 5: "跟注 40", 9: "过牌", 12: "下注 60" };
        await p
          .locator(".walkthrough")
          .getByText("弃牌", { exact: true })
          .click();
        await p.locator(".walkthrough [role=status]").waitFor();
        for (let n = 0; n < 15; n++) {
          if (picks[n])
            await p
              .locator(".walkthrough")
              .getByText(picks[n], { exact: true })
              .click();
          else await p.locator(".course-do").click();
        }
        await p.getByText(/你赢了这一手/).waitFor();
        assert.match(await p.locator(".course-figures").innerText(), /2,180/);
      }
      if (l.id === "payout") {
        await p.getByRole("button", { name: "平分", exact: true }).click();
        assert.match(await p.locator(".course-explain").innerText(), /2,030/);
      }
      if (l.id === "session") {
        await p.getByLabel("结算余额").fill("2900");
        await p.getByText(/本局净亏 100/).waitFor();
        await p.getByLabel("累计购买").fill("-1");
        await p.getByText(/请填写 0/).waitFor();
      }
      const answers = p.locator(".answers button");
      await answers.nth((l.answer + 1) % 3).click();
      await p.locator(".feedback.wrong").waitFor();
      await p.getByText("重试", { exact: true }).click();
      await answers.nth(l.answer).click();
      await p.locator(".feedback.right").waitFor();
      if (l.followUp) {
        const progress = () => p.locator("progress").evaluate((e) => e.value);
        assert.equal(await progress(), i);
        const second = p.getByRole("group", { name: "练习题 2" });
        await second.getByText("过牌摊牌").click();
        await second.locator(".feedback.wrong").waitFor();
        assert.equal(await progress(), i);
        await second.getByText("下注 60").click();
        await second.locator(".feedback.right").waitFor();
        assert.equal(await progress(), i + 1);
      }
    }
  }
  await p.reload();
  await open();
  assert.equal(
    await p.locator("progress").evaluate((e) => e.value),
    lessons.length,
  );
  assert.equal(
    await p.evaluate(() =>
      Object.keys(localStorage).some((k) => k.startsWith("pocketHands:")),
    ),
    false,
  );
  await p.getByText("返回选择玩法").click();
  await p.getByText("退出登录").click();
  await p.getByText("立即注册").waitFor();
  await register("Newcomer");
  await open();
  assert.equal(await p.locator("progress").evaluate((e) => e.value), 0);
  assert.deepEqual(errors, []);
  console.log("四种宽度、全课答题、跟打结算、补分计算、进度隔离通过");
} finally {
  await browser?.close();
  if (server.kill()) await once(server, "exit");
  await rm(data, { recursive: true, force: true });
}
