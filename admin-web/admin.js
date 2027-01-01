const $ = (selector) => document.querySelector(selector);
const icons = {
  invite: "M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3",
  users:
    "M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3.2a4 4 0 0 1 0 7.6M17 15a5 5 0 0 1 5 5v1",
  model:
    "M4 4h16v16H4zM9 9h6v6H9zM9 1v3m6-3v3M9 20v3m6-3v3M1 9h3m-3 6h3m16-6h3m-3 6h3",
  logout: "M10 3H3v18h7M8 12h13m-5-5 5 5-5 5",
  open: "M14 3h7v7M21 3 10 14M10 4H4v16h16v-6",
  check: "M22 12a10 10 0 1 1-10-10 10 10 0 0 1 10 10M8 12l3 3 5-6",
  ban: "M22 12a10 10 0 1 1-10-10 10 10 0 0 1 10 10M5 5l14 14",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6",
  refresh:
    "M21 10a9 9 0 0 0-16-4L3 9m0-6v6h6m-6 5a9 9 0 0 0 16 4l2-3m0 6v-6h-6",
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
};
const invitation = $("#invitation");
const dialog = $("dialog"),
  settings = $("#settings"),
  action = $("#action");
let users = [],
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
  clearInvitation();
  $("#invitation-list").replaceChildren();
  dialog.close();
  $("#app").hidden = true;
  $("#login").hidden = false;
  users = [];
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
  const page = ["#model", "#invites"].includes(location.hash) ? location.hash.slice(1) : "users";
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
  renderInvites(state.invites);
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
function render() {
  const query = $("#query").value.trim().toLowerCase(),
    filter = $("#filter").value;
  document.querySelectorAll("#users .stats strong").forEach((el, i) => {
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
    dateCell(row, user.createdAt);
    const actions = row.insertCell();
    for (const type of ["password", "ban", "delete"]) {
      const btn = document.createElement("button");
      btn.textContent =
        type === "password"
          ? "重置密码"
          : type === "delete"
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
    : "玩家在客户端注册后，账号会显示在这里。";
  $("#users footer").textContent = "共 " + rows.length + " 位用户";
}
function openAction(type, user, title) {
  current = { type, user };
  action.reset();
  $("#action .error").textContent = "";
  $("#action h2").textContent = title;
  const remove = type === "delete",
    password = type === "password";
  $("#action p").textContent = password
    ? "确定为「" + user.name + "」重置密码吗？系统将生成六位数字密码，原密码将失效，玩家需重新登录。"
    : "确定要" +
      title +
      "「" +
      user.name +
      "」吗？" +
      (remove
        ? "该账号将无法登录，删除后无法恢复。"
        : user.status === "banned"
          ? "玩家可再次登录。"
          : "玩家将退出游戏，暂时无法登录。");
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
    if (form === action) $("#cancel").disabled = true;
    try {
      await fn(Object.fromEntries(new FormData(form)));
    } catch (err) {
      error.textContent = err.message;
    } finally {
      button.disabled = false;
      if (form === action) $("#cancel").disabled = false;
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
const result = $("#reset-result");
const credentials = $("#credentials");
const copyStatus = $("#copy-status");
submit(action, async () => {
  const { type, user } = current;
  if (type === "password") {
    const { password } = await api(type, { id: user.id });
    if (!dialog.open || current?.user !== user) return;
    credentials.value = "用户名：" + user.name + "\n密码：" + password;
    action.hidden = true;
    result.hidden = false;
    $("#copy").focus();
    return;
  }
  await api(type, { id: user.id, banned: user.status !== "banned" });
  dialog.close();
  notify("已" + $("#confirm").textContent);
  await load();
});
$("#copy").onclick = async () => {
  const request = current;
  try {
    await navigator.clipboard.writeText(credentials.value);
    if (current === request) copyStatus.textContent = "已复制用户名和密码";
  } catch {
    if (current !== request) return;
    credentials.focus();
    credentials.select();
    copyStatus.textContent = "无法自动复制，请手动复制选中的两行内容。";
  }
};
function clearResult() {
  current = null;
  credentials.value = "";
  copyStatus.textContent = "";
  result.hidden = true;
  action.hidden = false;
}
$("#done").onclick = () => dialog.close();
dialog.onclose = clearResult;
window.addEventListener("pagehide", () => {
  dialog.close();
  clearInvitation();
  clearResult();
});
dialog.oncancel = (e) => {
  if ($("#confirm").disabled) e.preventDefault();
};
$("#cancel").onclick = () => dialog.close();
$("#query").oninput = $("#filter").onchange = render;
$("#refresh").onclick = () =>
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
    !dialog.open && !invitation.open
  )
    load().catch((e) => notify(e.message));
}, 6000);

function renderInvites(records) {
  const list = $("#invitation-list");
  list.replaceChildren();
  $("#no-invitations").hidden = records.length > 0;
  for (const { id, createdAt, usedAt, revokedAt, name } of records) {
    const item = document.createElement("li");
    const ref = document.createElement("div");
    ref.textContent = "邀请 #" + id.slice(0, 8);
    const date = document.createElement("p");
    date.textContent = new Date(createdAt).toLocaleString("zh-CN", { hour12: false });
    ref.append(date);
    const state = document.createElement("span");
    state.className = usedAt ? "active" : revokedAt ? "banned" : "pending";
    state.textContent = usedAt ? "已使用" : revokedAt ? "已撤销" : "未使用";
    item.append(ref, state);
    if (usedAt || revokedAt) {
      const info = document.createElement("div");
      info.textContent = usedAt ? name || "账号已删除" : "已失效";
      const time = document.createElement("p");
      time.textContent = new Date(usedAt || revokedAt).toLocaleString("zh-CN", { hour12: false });
      info.append(time);
      item.append(info);
    } else {
      const revoke = document.createElement("button");
      revoke.textContent = "撤销";
      revoke.onclick = async () => {
        if (!confirm("撤销邀请 #" + id.slice(0, 8) + "？撤销后无法再用它注册。")) return;
        revoke.disabled = true;
        try {
          await api("revoke-invite", {id});
          notify("邀请已撤销");
        } catch (e) {
          notify(e.message);
        } finally {
          revoke.disabled = false;
          load().catch(e => notify(e.message));
        }
      };
      item.append(revoke);
    }
    list.append(item);
  }
}
function clearInvitation() {
  $("#new-code").value = "";
  $("#invite-feedback").textContent = "";
  invitation.close();
}
$("#issue").onclick = async () => {
  $("#issue").disabled = true;
  try {
    const {code, id} = await api("invite", {});
    if ($("#app").hidden) return;
    $("#invite-ref").textContent = "邀请 #" + id.slice(0, 8);
    $("#new-code").value = code;
    invitation.showModal();
    $("#copy-invite").focus();
    await load();
  } catch (e) {
    notify(e.message);
  } finally {
    $("#issue").disabled = false;
  }
};
$("#copy-invite").onclick = async () => {
  const input = $("#new-code");
  try {
    await navigator.clipboard.writeText(input.value);
    $("#invite-feedback").textContent = "已复制邀请码";
  } catch {
    input.select();
    $("#invite-feedback").textContent = "无法自动复制，请手动复制选中的数字。";
  }
};
$("#close-invite").onclick = clearInvitation;
invitation.onclose = clearInvitation;
$("#refresh-invites").onclick = () => load().catch(e => notify(e.message));
