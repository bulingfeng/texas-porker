import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const { version, ...groups } = read("./tokens.json");
if (version !== read("../package.json").version)
  throw Error("设计与应用版本不一致");
const values = new Map(
  Object.entries(groups).flatMap(([group, entries]) =>
    Object.entries(entries).map(([key, value]) => [group + "." + key, value]),
  ),
);
const ref = /^\{(.+)\}$/;
function resolve(key, trail = []) {
  if (!values.has(key) || trail.includes(key)) throw Error("无效引用 " + key);
  const value = values.get(key),
    match = value.match(ref);
  return match ? resolve(match[1], [...trail, key]) : value;
}
const variable = (k) => "--" + k.replace(".", "-");
const css =
  "/* PocketLab v" +
  version +
  " · generated from design/tokens.json */\n:root {\n" +
  [...values]
    .map(([k, v]) => {
      resolve(k);
      return (
        "  " +
        variable(k) +
        ": " +
        v.replace(ref, (_, name) => "var(" + variable(name) + ")") +
        ";"
      );
    })
    .join("\n") +
  "\n}\n";
const headings = {
  palette: "基础色",
  color: "界面语义色",
  nav: "顶部导航",
  "empty-seat": "好友桌空座",
  waiting: "等待与发牌",
  reset: "后台密码重置与复制反馈",
  "model-check": "客户端模型检查与提示",
  player: "玩家身份与状态",
  action: "行动按钮",
  table: "牌桌与花色",
  font: "字体",
  space: "间距",
  radius: "圆角",
  shadow: "阴影",
  motion: "动效时长",
};
const guide = Object.keys(groups)
  .map((group) => {
    const cells = Object.keys(groups[group])
      .map((key) => {
        const id = group + "." + key,
          value = resolve(id),
          name = variable(id);
        let sample = "";
        if (value.startsWith("#")) sample = "background:" + value;
        else if (key.endsWith("size")) sample = "font-size:" + value;
        else if (key.endsWith("weight")) sample = "font-weight:" + value;
        else if (key.endsWith("radius"))
          sample = "background:var(--color-primary);border-radius:" + value;
        else if (
          group === "space" ||
          key.endsWith("gap") ||
          key.endsWith("padding")
        )
          sample = "width:" + value + ";background:var(--color-primary)";
        else if (
          (group === "nav" || group === "waiting") &&
          !key.endsWith("-shadow")
        )
          sample =
            "background:var(--color-selected);border:1px solid var(--color-primary);" +
            (key.endsWith("width")
              ? "height:18px;width:calc(" + value + " / 3)"
              : "width:24px;height:calc(" + value + " / 2)");
        else if (group === "radius")
          sample = "background:var(--color-primary);border-radius:" + value;
        else if (group === "shadow" || key.endsWith("-shadow"))
          sample = "box-shadow:" + value;
        else if (group === "font")
          sample =
            "font-" +
            (key === "family"
              ? "family"
              : value.endsWith("px")
                ? "size"
                : "weight") +
            ":" +
            value;
        else if (key.includes("opacity"))
          sample = "opacity:" + value + ";background:var(--color-primary)";
        return (
          '<div><i style="' +
          sample +
          '">' +
          (group === "font" || key.endsWith("size") || key.endsWith("weight")
            ? "Aa"
            : "") +
          "</i><span><code>" +
          name +
          "</code><small>" +
          value +
          "</small></span></div>"
        );
      })
      .join("");
    return "<h2>" + headings[group] + "</h2><section>" + cells + "</section>";
  })
  .join("");
const html =
  existsSync(new URL("./guide.html", import.meta.url)) &&
  readFileSync(new URL("./guide.html", import.meta.url), "utf8")
    .replaceAll("@version", version)
    .replace("@css", css)
    .replace("@guide", guide);
if (!process.argv.includes("--check"))
  mkdirSync(new URL("../public/assets/", import.meta.url), { recursive: true });
for (const [file, content] of [
  ["./tokens.css", css],
  ["../public/assets/tokens.css", css],
  ["../public/design-tokens.html", html],
]) {
  if (!content) continue;
  const path = new URL(file, import.meta.url);
  if (process.argv.includes("--check")) {
    if (readFileSync(path, "utf8") !== content)
      throw Error(file + " 需要执行 npm run tokens");
  } else writeFileSync(path, content);
}
console.log("PocketLab v" + version, values.size + " tokens");
