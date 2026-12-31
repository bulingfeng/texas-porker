const $ = (selector) => document.querySelector(selector);
const icons = {
  users:
    "M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3.2a4 4 0 0 1 0 7.6M17 15a5 5 0 0 1 5 5v1",
  model:
    "M4 4h16v16H4zM9 9h6v6H9zM9 1v3m6-3v3M9 20v3m6-3v3M1 9h3m-3 6h3m16-6h3m-3 6h3",
  logout: "M10 3H3v18h7M8 12h13m-5-5 5 5-5 5",
  open: "M14 3h7v7M21 3 10 14M10 4H4v16h16v-6",
  plus: "M12 4v16M4 12h16",
  check: "M22 12a10 10 0 1 1-10-10 10 10 0 0 1 10 10M8 12l3 3 5-6",
  ban: "M22 12a10 10 0 1 1-10-10 10 10 0 0 1 10 10M5 5l14 14",
  ticket: "M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v2m0 4v2m0 4v2",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6",
  refresh:
    "M21 10a9 9 0 0 0-16-4L3 9m0-6v6h6m-6 5a9 9 0 0 0 16 4l2-3m0 6v-6h-6",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
};
function icon(name) {
  return (
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[name] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
document
  .querySelectorAll(".brand")
  .forEach((el) => el.append($("#brand").content.cloneNode(true)));
const labels = {
  active: "正常",
  banned: "已禁玩",
  pending: "待使用",
  used: "已注册",
  disabled: "已失效",
};
const dialog = $("dialog"),
  settings = $("#settings"),
  action = $("#action");
let users = [],
  invites = [],
  timer,
  current,
  revision = 0;
function notify(message) {
  clearTimeout(timer);
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  timer = setTimeout(() => ($("#toast").hidden = true), 2400);
}
function signedOut() {
  revision++;
  dialog.close();
  $("#app").hidden = true;
  $("#login").hidden = false;
  users = [];
  invites = [];
  document.querySelectorAll("tbody").forEach((body) => body.replaceChildren());
  settings.reset();
  $("#auth").reset();
}
async function api(path, data) {
  const res = await fetch(
    "/api/admin/" + path,
    data === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const result = await res.json();
  if (res.status === 401) signedOut();
  if (!res.ok) throw Error(result.error || "请求失败，请重试");
  return result;
}
function route() {
  const page = ["#model", "#invites"].includes(location.hash)
    ? location.hash.slice(1)
    : "users";
  for (const link of document.querySelectorAll("nav a")) {
    const selected = link.hash === "#" + page;
    link.classList.toggle("selected", selected);
    if (selected) $("#crumb").textContent = "管理后台  /  " + link.textContent;
  }
  $("#model").hidden = page !== "model";
  $("#users").hidden = page !== "users";
  $("#invites").hidden = page !== "invites";
  if (!$("#app").hidden && page !== "model")
    load().catch((e) => notify(e.message));
}
onhashchange = route;
route();
async function load(full = false) {
  const id = ++revision;
  const state = await api("state");
  if (id !== revision) return;
  users = state.users;
  invites = state.invites;
  if (full) {
    const { url, model, hasKey } = state.model;
    settings.elements.url.value = url || "";
    settings.elements.model.value = model || "";
    const key = settings.elements.key;
    key.value = "";
    key.required = !hasKey;
    key.placeholder = hasKey
      ? "••••••••  已保存，留空保留原密钥"
      : "输入 API Key";
  }
  render();
  $("#login").hidden = true;
  $("#app").hidden = false;
}
function statusCell(row, status) {
  const tag = document.createElement("span");
  tag.className = status;
  tag.textContent = labels[status];
  row.insertCell().append(tag);
}
function dateCell(row, time) {
  const cell = row.insertCell();
  cell.className = "date";
  cell.textContent = new Date(time).toLocaleString("zh-CN", { hour12: false });
}
function renderInvites() {
  const query = $("#inviteQuery").value.trim().toLowerCase();
  const status = $("#inviteFilter").value;
  const body = $("#invites tbody");
  body.replaceChildren();
  for (const invite of invites) {
    if (status && status !== invite.status) continue;
    if (
      ![invite.code, invite.name || ""].some((s) =>
        s.toLowerCase().includes(query),
      )
    )
      continue;
    const row = body.insertRow();
    const code = row.insertCell();
    code.textContent = invite.code;
    if (invite.status !== "disabled") {
      const copy = document.createElement("button");
      copy.innerHTML = icon("copy");
      copy.title = "复制邀请码";
      copy.setAttribute("aria-label", copy.title);
      copy.onclick = () => copyCode(invite.code);
      code.append(copy);
    }
    statusCell(row, invite.status);
    row.insertCell().textContent = invite.name || "—";
    dateCell(row, invite.createdAt);
  }
  $("#invites .empty").hidden = body.rows.length > 0;
  $("#invites .empty h2").textContent = invites.length
    ? "未找到匹配的邀请"
    : "还没有邀请记录";
  $("#invites .empty p").textContent = invites.length
    ? "请调整搜索词或状态筛选。"
    : "点击「生成邀请码」，将邀请码发给玩家。";
  $("#invites footer").textContent = "共 " + body.rows.length + " 条邀请";
}
function render() {
  renderInvites();
  const query = $("#query").value.trim().toLowerCase(),
    filter = $("#filter").value;
  document.querySelectorAll("strong").forEach((el, i) => {
    el.textContent = i
      ? users.filter((u) => u.status === Object.keys(labels)[i - 1]).length
      : users.length;
  });
  const rows = users.filter(
    (u) =>
      (!filter || filter === u.status) && u.name.toLowerCase().includes(query),
  );
  const body = $("#users tbody");
  body.replaceChildren();
  for (const user of rows) {
    const row = body.insertRow();
    const name = row.insertCell();
    const avatar = document.createElement("b");
    avatar.textContent = Array.from(user.name)[0] || "♠";
    name.append(avatar, user.name);
    statusCell(row, user.status);
    dateCell(row, user.joinedAt || user.createdAt);
    const actions = row.insertCell();
    for (const type of ["ban", "delete"]) {
      const btn = document.createElement("button");
      btn.textContent =
        type === "delete"
          ? "删除"
          : user.status === "banned"
            ? "解除禁玩"
            : "禁玩";
      btn.onclick = () => openAction(type, user, btn.textContent);
      actions.append(btn);
    }
  }
  $("#empty").hidden = !!rows.length;
  $("#empty h2").textContent = users.length ? "未找到匹配的用户" : "还没有用户";
  $("#empty p").textContent = users.length
    ? "请调整搜索词或状态筛选。"
    : "玩家通过邀请完成注册后，会显示在这里。";
  $("#users footer").textContent = "共 " + rows.length + " 位用户";
}
async function copyCode(code) {
  try {
    await navigator.clipboard.writeText(code);
    notify("邀请码已复制");
  } catch {
    prompt("请手动复制邀请码", code);
  }
}
function openAction(type, user, title) {
  current = { type, user };
  action.reset();
  $("#action .error").textContent = "";
  $("#action h2").textContent = title;
  const remove = type === "delete";
  $("#action p").textContent =
    "确定要" +
    title +
    "「" +
    user.name +
    "」吗？" +
    (remove
      ? "该用户的会话和邀请码将失效，删除后无法恢复。"
      : user.status === "banned"
        ? "用户可再次凭原邀请码进入。"
        : "用户将无法继续游戏或重新进入。");
  $("output").hidden = true;
  $("#cancel").textContent = "取消";
  $("#confirm").textContent = title;
  $("#confirm").classList.toggle("danger", remove);
  dialog.showModal();
}
function submit(form, fn) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = e.submitter || form.querySelector("button:last-child");
    const error = form.querySelector(".error");
    error.textContent = "";
    button.disabled = true;
    try {
      await fn(Object.fromEntries(new FormData(form)));
    } catch (err) {
      error.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
}
submit($("#auth"), async (data) => {
  await api("login", data);
  await load(true);
});
submit(settings, async (data) => {
  await api("model", data);
  await load(true);
  notify("模型配置已保存");
});
submit(action, async (data) => {
  const { type, user } = current;
  if (type === "copy") {
    await copyCode($("output").textContent);
    dialog.close();
    return;
  }
  await api(type, { id: user.id, banned: user.status !== "banned" });
  dialog.close();
  notify("已" + $("#confirm").textContent);
  await load();
});
$("#new").onclick = async () => {
  const button = $("#new");
  button.disabled = true;
  try {
    const { code } = await api("invite", {});
    current = { type: "copy" };
    $("#action .error").textContent = "";
    $("#action h2").textContent = "邀请码已生成";
    $("#action p").textContent =
      "请将邀请码发给玩家本人。注册后，玩家仍可用此码登录。";
    $("output").textContent = code;
    $("output").hidden = false;
    $("#cancel").textContent = "完成";
    $("#confirm").textContent = "复制邀请码";
    $("#confirm").classList.remove("danger");
    $("#inviteQuery").value = $("#inviteFilter").value = "";
    dialog.showModal();
    await load();
  } catch (err) {
    notify(err.message);
  } finally {
    button.disabled = false;
  }
};
$("#inviteQuery").oninput = $("#inviteFilter").onchange = renderInvites;
$("#cancel").onclick = () => dialog.close();
$("#query").oninput = $("#filter").onchange = render;
$("#inviteRefresh").onclick = $("#refresh").onclick = () =>
  load()
    .then(() => notify("列表已刷新"))
    .catch((e) => notify(e.message));
$("#logout").onclick = () =>
  api("logout", {})
    .then(signedOut)
    .catch((e) => notify(e.message));
load(true).catch((e) => {
  if ($("#login").hidden) {
    signedOut();
    notify(e.message);
  }
});
setInterval(() => {
  if (
    !document.hidden &&
    !$("#app").hidden &&
    $("#model").hidden &&
    !dialog.open
  )
    load().catch((e) => notify(e.message));
}, 6000);
