// Run the full training path without using a provider or a real account.
import { createRoomServer } from "../frontend/room-service.js";
const server = createRoomServer(host => host === "127.0.0.1:" + server.address().port, "", {
  async transport(url, { body }) {
    const view = JSON.parse(JSON.parse(body).messages[1].content);
    const content = JSON.stringify({ equity: 0.32, action: view.legal.call });
    return Response.json({ choices: [{ message: { content } }] });
  },
});
server.listen(0, "127.0.0.1", () => console.log("http://127.0.0.1:" + server.address().port));
