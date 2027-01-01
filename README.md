# PocketLab — Texas Hold’em

English · [简体中文](README.zh-CN.md)

PocketLab is a browser-based Texas Hold’em practice table for solo play and small games with friends and family. It uses virtual chips. The game interface is in Simplified Chinese.

- **Practice** at a six-seat table with up to five bots. The first hand opens on a sample flop. Choose **下一手** for a fresh deal or **牌桌设置** to adjust bot difficulty.
- **Play with friends** in a human-only room. Sign in to host. Friends can join as guests using the room link.
- **Review decisions** under 数据分析 → 牌局记录. Filter by date, replay a hand or select hands for local simulations.

## Run with Docker Compose

Install Git and Docker Desktop, or Docker Engine with the Compose plugin. Start Docker and make sure port 8080 is free. Docker builds the app and sets up SQLite automatically.

```sh
git clone --branch v0.3.0 https://github.com/bulingfeng/texas-porker.git
cd texas-porker
docker compose up -d --build --wait
docker compose ps
```

Open the [player app](http://localhost:8080) and choose 立即注册. Use 1–12 case-sensitive English letters and a nonblank password of 1–64 characters. Check [legacy API health](http://localhost:8080/api/health).

## v0.3.0 administration and accounts

On the host computer, open [the admin panel](http://localhost:8080/admin/). Retrieve the randomly generated password from the repository root. Keep the output private.

```sh
docker compose exec -T rooms cat /app/data/admin-password
```

Save the admin password before signing in. The first successful sign-in removes the file. Upgrades retain the previous admin password.
1. Invite codes expire on upgrade. Existing users keep their IDs and ban status. Duplicate names receive suffixes such as _2. Reset each old account under 用户管理 and privately share the six-digit password shown once. Resets, bans and deletions disconnect active sessions.
2. Set the endpoint, model and key under 模型设置. A blank key retains the previous key. Solo mode checks for complete settings. Training and review run locally without external inference.

## Host a home game

By default, only the host computer can connect. For a trusted home network, put these lines in `.env` at the repository root. Replace the example with the host computer’s LAN IPv4 address.

```dotenv
LAN_IP=192.168.1.100
COMPOSE_FILE=compose.yaml:compose.lan.yaml
```

Run `docker compose up -d --build --wait`. The host keeps its local port 8080 and the player app is also published on the selected LAN address. On Windows, separate Compose files with a semicolon. Update LAN_IP and redeploy if the address changes. Admin and legacy API routes stay on the local listener. Use HTTP only on a trusted network.

- Sign in, select 真人玩, enter a nickname and optionally set a room password. Choose 确认, then 邀请好友 at the waiting table.
- Share the link and send any password separately. Each new player verifies it. The host can deal with at least two players. Newcomers wait for the next hand.
- Each player starts with 2,000 virtual chips per visit. Balances carry over between hands. Top-ups while waiting or after settlement do not count as winnings.

## Storage and maintenance

| Data | Where it lives |
| --- | --- |
| Accounts, model settings and admin password verifier | accounts.sqlite and model.key in the accounts volume. Sign in again after a restart. |
| Player profile, hand history and course progress | Browser local storage. A different browser, hostname or port has separate data. |
| Live multiplayer rooms | Memory of the `rooms` process. Restarting it ends active games. |
| Legacy heads-up guests, rooms and chip ledger | SQLite at `/app/data/poker.sqlite` in the `sqlite` Docker volume. Separate from browser training history. |

Upgrades create an `accounts.sqlite.v02-*` snapshot that may contain old keys and codes. Protect the whole accounts volume and include model.key in backups. To roll back, stop services, preserve the current volume, restore the old snapshot and original admin-password file in a separate volume and switch to the previous code. Changes since upgrade will be lost.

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

Run `npm test` and `npm run build` to test and build. Install Google Chrome and run `npm run test:browser` for a two-player test with isolated data.

Run `npm run test:accounts` to exercise admin and player workflows with a temporary database.
