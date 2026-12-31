import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { createRooms } from "./rooms.js";

const port = 5181;
const host = process.env.ROOM_HOST || "127.0.0.1";
const allowed = new Set([
  "localhost:5173",
  "127.0.0.1:5173",
  "localhost:8080",
  "127.0.0.1:8080",
  ...(process.env.ROOM_ALLOWED_HOSTS || "").split(",").map((s) => s.trim()).filter(Boolean),
]);
const connect = createRooms("");
const http = createServer((req, res) => res.writeHead(404).end());
const ws = new WebSocketServer({
  server: http,
  maxPayload: 450000,
  path: "/table",
  verifyClient: ({ origin, req }) =>
    allowed.has(req.headers.host) &&
    ["http://", "https://"].some((scheme) => scheme + req.headers.host === origin),
});
ws.on("connection", (socket, req) => {
  const send = (message) => {
    if (socket.readyState !== 1) return;
    // Use the verified public origin, never the internal room service address.
    if (message.link) message.link = req.headers.origin + message.link;
    socket.send(JSON.stringify(message));
  };
  const c = connect(send);
  socket.alive = true;
  socket.on("pong", () => (socket.alive = true));
  socket.on("message", (data) => {
    try {
      c.receive(JSON.parse(data));
    } catch (e) {
      send({ error: e.message });
    }
  });
  socket.on("close", c.leave);
  socket.on("error", () => socket.terminate());
});
setInterval(() => {
  for (const s of ws.clients) {
    if (!s.alive) s.terminate();
    else {
      s.alive = false;
      s.ping();
    }
  }
}, 15000).unref();
http.listen(port, host, () => console.log("Room server:", host, port));
