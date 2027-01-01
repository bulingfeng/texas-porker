import { createRoomServer } from "./room-service.js";

const port = Number(process.env.PORT || 5181);
const publicURL = process.env.ROOM_PUBLIC_URL
  ? new URL(process.env.ROOM_PUBLIC_URL)
  : null;
let allowed = [];
const http = createRoomServer((host) => allowed.includes(host), publicURL?.origin);
http.listen(port, process.env.ROOM_HOST || "127.0.0.1", () => {
  const actual = http.address().port;
  const base = "http://127.0.0.1:" + actual;
  allowed = [
    "127.0.0.1:" + actual,
    "localhost:" + actual,
    "localhost:5173",
    "127.0.0.1:5173",
    "localhost:8080",
    "127.0.0.1:8080",
    publicURL?.host,
    ...(process.env.ROOM_ALLOWED_HOSTS || "").split(",").map((h) => h.trim()),
  ].filter(Boolean);
  console.log("PocketLab", base, base + "/admin/");
});
