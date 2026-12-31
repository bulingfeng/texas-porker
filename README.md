# PocketLab — Texas Hold’em

English · [简体中文](README.zh-CN.md)

PocketLab is a browser-based Texas Hold’em practice table for solo play and small games with friends and family. It uses virtual chips. The game interface is in Simplified Chinese.

- **Practice** at a six-seat table with up to five bots. The first hand opens on a sample flop. Choose **下一手** for a fresh deal or **牌桌设置** to adjust bot difficulty.
- **Play with friends** in a real-time room. Choose human players only or let bots fill empty seats.
- **Review decisions** in **牌局记录**. Replay a hand, select hands for local odds simulations, or explore **数据分析** and **课程教学**. The coach runs in the browser without an external API key.

## Run with Docker Compose

Install Git and Docker Desktop, or Docker Engine with the Compose plugin. Start Docker and make sure port 8080 is free. Docker builds the app and sets up SQLite automatically.

```sh
git clone https://github.com/bulingfeng/texas-porker.git
cd texas-porker
docker compose up -d --build --wait
docker compose ps
```

Open [PocketLab](http://localhost:8080). The training table should appear immediately. The three services are `web` (Nginx and the React app), `rooms` (WebSocket games), and `api` (the legacy heads-up API). [API health](http://localhost:8080/api/health) should return `{"ok":true}`.

To try a multiplayer hand on one computer, choose **邀请好友** → **创建并邀请**, copy the link, and open it in a private browser window. Join with **加入房间**, then select **开始发牌** in the host window.

## Invite players on your home network

The default address only works on the host computer. To play across devices, find the host’s LAN IPv4 address and replace **both** example addresses below. Create or edit `.env` next to `compose.yaml`.

```dotenv
WEB_BIND=192.168.1.100
ROOM_ALLOWED_HOSTS=192.168.1.100:8080
```

1. Run `docker compose up -d --wait` after saving the file. Finish any active games first.
2. On the host, open `http://192.168.1.100:8080` with your actual address. Invite links use the address in the browser.
3. Send the link to players on the same network. If they cannot connect, check that the host allows inbound TCP 8080 from the LAN and that Wi-Fi client isolation is off.

Use this HTTP setup only on a trusted network. To return to local-only access, remove both settings and run `docker compose up -d --wait` again.

## Storage and maintenance

| Data | Where it lives |
| --- | --- |
| Player profile, hand history and course progress | Browser local storage. A different browser, hostname or port has separate data. |
| Live multiplayer rooms | Memory of the `rooms` process. Restarting it ends active games. |
| Legacy heads-up guests, rooms and chip ledger | SQLite at `/app/data/poker.sqlite` in the `sqlite` Docker volume. Separate from browser training history. |

Run these commands from the repository root.

| Task | Command |
| --- | --- |
| Inspect recent logs | `docker compose logs --tail=100 web rooms api` |
| Stop and keep the database | `docker compose down` |
| Update | `git pull --ff-only` followed by `docker compose up -d --build --wait` |

Avoid `docker compose down -v` if you want to keep the SQLite volume.

## Develop without Docker

Use Node.js 24 or 26 and npm. From the cloned repository, run the following commands.

```sh
npm run setup
npm run dev
```

Open [the Vite dev server](http://localhost:5173). The room service uses port 5181 and the API uses port 3000. The local SQLite file defaults to `data/poker.sqlite`. Set `SQLITE_PATH` to use a different file.

In a second terminal, run `npm test` for the automated tests and `npm run build` for type checking and the production frontend build. With Google Chrome installed, run `POKER_URL=http://localhost:5173 npm run test:browser` in a POSIX shell to test the dev server. The same test defaults to the Docker app at port 8080 when `POKER_URL` is unset.
