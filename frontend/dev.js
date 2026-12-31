import "./server.js";
import { createServer } from "vite";
const vite = await createServer({
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    proxy: {
      "/admin": "http://127.0.0.1:5181",
      "/api": "http://127.0.0.1:5181",
      "/table": { target: "ws://127.0.0.1:5181", ws: true },
    },
  },
});
await vite.listen();
vite.printUrls();
