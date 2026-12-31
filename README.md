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

Open [the player app](http://localhost:8080). Choose **访客组局** to host or join a game without registering. The full practice table requires a personal invite code. The [legacy API health check](http://localhost:8080/api/health) should return `{"ok":true}`.

## v0.2.0 administration and accounts

On the host computer, open [the admin panel](http://localhost:8080/admin/). Retrieve the randomly generated password from the repository root. Keep the output private.

```sh
docker compose exec -T rooms cat /app/data/admin-password
```

1. Generate a personal code under **邀请用户** and share it privately. A player appears in **用户管理** only after choosing a nickname and registering. The same code is their login credential.
2. Use **用户管理** to search, ban, unban or delete accounts. Banning or deleting an account disconnects its sessions. Deletion retires the code permanently. Account bans cannot identify anonymous guests.
3. **模型设置** saves the endpoint, model and API key. A blank key keeps the existing one. The app makes no external inference calls. Protect the volume as configuration is stored locally without encryption.

## Host a home game

By default, only the host computer can connect. For a trusted home network, put these lines in `.env` at the repository root. Replace the example with the host computer’s LAN IPv4 address.

```dotenv
LAN_IP=192.168.1.100
COMPOSE_FILE=compose.yaml:compose.lan.yaml
```

Run `docker compose up -d --build --wait`. The host keeps its local port 8080 and the player app is also published on the selected LAN address. On Windows, separate Compose files with a semicolon. Update LAN_IP and redeploy if the address changes. Admin and legacy API routes stay on the local listener. Use HTTP only on a trusted network.

- Choose **访客组局** or **邀请好友** at the practice table. Select bots or human players only, enter an optional room password and choose **创建并邀请**.
- Share the generated room link. Every new player must enter the password separately if one is set. Room links never include it. A room link is separate from a personal login code.
- A newcomer takes over an eligible bot’s original cards, stack and result for the current hand. Turn order stays the same. If no bot is eligible, the player waits or sees a full-room notice. Seats managed for disconnected humans are reserved until the hand ends.

## Storage and maintenance

| Data | Where it lives |
| --- | --- |
| Accounts, invitations, model settings and admin password | accounts.sqlite and admin-password in the accounts volume. Sign in again after a restart. |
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

Open [the Vite dev server](http://localhost:5173). The room service uses port 5181 and the API uses port 3000. The development admin panel is at http://localhost:5173/admin/ with its own password in .pocketlab/admin-password. The legacy local SQLite file defaults to `data/poker.sqlite`. Set `SQLITE_PATH` to use a different file.

In a second terminal, run `npm test` for the automated tests and `npm run build` for type checking and the production frontend build. With Google Chrome installed, run `POKER_URL=http://localhost:5173 npm run test:browser` in a POSIX shell to test the dev server. The same test defaults to the Docker app at port 8080 when `POKER_URL` is unset.

Run `npm run test:accounts` to exercise admin and player workflows with a temporary database.
