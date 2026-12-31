import React, { useState, useRef } from "react";
import { Camera, Check } from "lucide-react";

export function loadProfile(user) {
  return (
    JSON.parse(localStorage.getItem("pocketProfile:" + user.id) || "null") ?? {
      name: user.name,
      bio: "",
      avatar: 0,
    }
  );
}

export default function Profile({
  user,
  leave,
  profile,
  Avatar,
  onSave,
  close,
}) {
  const [draft, setDraft] = useState(profile);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef(null);
  const update = (patch) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setError("");
  };
  async function upload(event) {
    const image = event.target.files[0];
    if (!image) return;
    event.target.value = "";
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(image.type) ||
      image.size > 5 * 1024 * 1024
    )
      return setError("请选择不超过 5 MB 的 JPG、PNG 或 WebP 图片。");
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(image);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const side = Math.min(bitmap.width, bitmap.height);
      canvas
        .getContext("2d")
        .drawImage(
          bitmap,
          (bitmap.width - side) / 2,
          (bitmap.height - side) / 2,
          side,
          side,
          0,
          0,
          256,
          256,
        );
      bitmap.close();
      update({ avatar: canvas.toDataURL("image/webp", 0.88) });
    } catch {
      setError("无法读取这张图片，请换一张再试。");
    } finally {
      setBusy(false);
    }
  }
  function save(e) {
    e.preventDefault();
    const next = { ...draft, name: draft.name.trim(), bio: draft.bio.trim() };
    if (!next.name) return setError("请输入昵称。");
    try {
      localStorage.setItem("pocketProfile:" + user.id, JSON.stringify(next));
    } catch {
      return setError("浏览器存储空间不足，资料未保存。");
    }
    onSave(next);
    close();
  }
  return (
    <form className="editor" onSubmit={save}>
      <div className="portrait">
        <Avatar i={draft.avatar} />
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={() => file.current.click()}
          >
            <Camera />
            {busy ? "读取中…" : "上传头像"}
          </button>
          <input
            hidden
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={upload}
          />
          <small>JPG、PNG、WebP · 最大 5 MB</small>
        </div>
      </div>
      <div className="choices">
        {["玩家", "小猫", "狐狸", "熊猫", "灰猫", "小熊"].map((label, i) => (
          <button
            key={i}
            type="button"
            disabled={busy}
            aria-label={label + "头像"}
            aria-pressed={i === draft.avatar}
            onClick={() => update({ avatar: i })}
          >
            <Avatar i={i} />
          </button>
        ))}
      </div>
      <label>
        昵称 <small>{draft.name.length} / 12</small>
        <input
          maxLength={12}
          placeholder="输入牌桌昵称"
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <label>
        个人简介 <small>{draft.bio.length} / 120</small>
        <textarea
          rows={3}
          maxLength={120}
          placeholder="介绍一下自己，或写下你的打牌风格…"
          value={draft.bio}
          onChange={(e) => update({ bio: e.target.value })}
        />
      </label>
      {error && <div role="alert">{error}</div>}
      <div className="savebar">
        <button type="button" onClick={leave} style={{ marginRight: "auto" }}>
          退出登录
        </button>
        <button type="button" onClick={close}>
          取消
        </button>
        <button className="primary" disabled={busy}>
          <Check />
          保存资料
        </button>
      </div>
    </form>
  );
}
