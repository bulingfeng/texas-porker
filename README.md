# PocketLab — Texas Hold’em

English · [简体中文](README.zh-CN.md)

PocketLab is a browser-based Texas Hold’em practice table for solo play and small games with friends and family. It uses virtual chips. The game interface is in Simplified Chinese.

- **Practice** at a six-seat table with up to five bots. The first hand opens on a sample flop. Choose **下一手** for a fresh deal or **牌桌设置** to adjust bot difficulty.
- **Play with friends** in a human-only room. Sign in to host. Friends can join as guests using the room link.
- **Review decisions** under 数据分析 → 牌局记录. Filter by date, replay a hand or select hands for local simulations.

## Two ways to run the server

Choose one route. Both provide the player app, admin panel, multiplayer rooms, legacy API and SQLite. Players only need a browser. No separate database server, PostgreSQL or Redis is required.

| Host | Docker Compose | Native |
| --- | --- | --- |
| Windows | Docker Desktop with WSL 2 and Linux containers | Node.js 24, PowerShell |
| macOS | Docker Desktop for your chip | Node.js 24, Terminal |
| Linux | Docker Engine and Compose plugin | Node.js 24, Bash |

Both default to local port 8080 and use separate storage. Switching modes does not migrate accounts. Start in a new folder. For an existing installation, open the repository root and back up first.

### 1. Get v0.3.0

- **Windows** Install [Git for Windows](https://git-scm.com/download/win) and reopen PowerShell.
- **macOS** Run `git --version` in Terminal and install the command line tools if prompted.
- **Linux** These examples use Ubuntu / Debian. Install Git and download tools first.

```bash
sudo apt update
sudo apt install -y git curl ca-certificates xz-utils
```

Run these commands on any platform. Run all subsequent commands in the folder containing `compose.yaml` and `package.json`.

```sh
git clone --branch v0.3.0 https://github.com/bulingfeng/texas-porker.git
cd texas-porker
```

## Option A · Docker Compose

### Windows

Use a supported Windows 10/11 installation with virtualization enabled. For a first WSL installation, run `wsl --install` in an elevated PowerShell, restart if prompted, then run `wsl --update`. Follow the [Windows installation guide](https://docs.docker.com/desktop/setup/install/windows-install/) to install and open Docker Desktop. Select the WSL 2 backend and Linux containers. Return to the project directory in a normal PowerShell. Docker Desktop does not support Windows Server. Use native Node on a supported system or follow the Linux instructions inside a Linux VM.

### macOS

Run `uname -m`. Choose the Apple Silicon installer for `arm64` or Intel for `x86_64`. Follow the [macOS installation guide](https://docs.docker.com/desktop/setup/install/mac-install/), open Docker.app and wait for the engine to start.

### Linux

Follow the [Ubuntu](https://docs.docker.com/engine/install/ubuntu/) or [Debian](https://docs.docker.com/engine/install/debian/) instructions to configure Docker's official package repository. Then run the following. If your account lacks Docker access, prefix subsequent `docker` commands with `sudo`.

```bash
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

### Start and manage the stack on all three platforms

```sh
docker version
docker compose version
docker compose up -d --build --wait
docker compose ps
```

The first run downloads images, builds the app and initializes two persistent volumes. Check that web, api and rooms are running, then open the [player app](http://127.0.0.1:8080/). You can close the terminal. Keep the Docker engine running.

| Task | Command |
| --- | --- |
| Logs | `docker compose logs --tail=100 web rooms api` |
| Stop and retain data | `docker compose stop` |
| Start again | `docker compose up -d --wait` |
| Restart | `docker compose restart` |
| Update | Back up, run `git pull --ff-only`, then `docker compose up -d --build --wait` |

## Option B · Run directly on the host

Use the latest Node.js 24.x with bundled npm. One Node process serves the built app, admin panel, rooms and legacy endpoints. Docker, WSL and Nginx are unnecessary. Run as a regular user and include development dependencies for the build.

### Windows · PowerShell

Choose a 24.x Windows installer from [Node.js downloads](https://nodejs.org/en/download). Include npm and the PATH entry, reopen PowerShell and return to the project. Using `npm.cmd` avoids PowerShell script policy issues.

```powershell
node -v
npm.cmd -v
npm.cmd run setup
npm.cmd run build
npm.cmd start
```

### macOS · Terminal

Install the macOS 24.x .pkg from [Node.js downloads](https://nodejs.org/en/download) or select 24.x with your version manager. Reopen Terminal and return to the checkout.

```bash
node -v
npm -v
npm run setup
npm run build
npm start
```

### Linux · Bash

Skip the first block if Node.js 24 is installed. This example installs the [official Node.js 24 binaries](https://nodejs.org/dist/latest-v24.x/) under your home directory on x86_64 or ARM64 Ubuntu / Debian. Use a dedicated destination.

```bash
(
  set -eu
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) echo "Unsupported architecture"; exit 1 ;;
  esac
  cd "$(mktemp -d)"
  base=https://nodejs.org/dist/latest-v24.x
  curl -fsSLO "$base/SHASUMS256.txt"
  file=$(awk -v suffix="linux-$arch.tar.xz" 'index($2,suffix) {print $2; exit}' SHASUMS256.txt)
  test -n "$file"
  curl -fsSLO "$base/$file"
  grep -F "  $file" SHASUMS256.txt | sha256sum -c -
  mkdir -p "$HOME/.local/node24"
  tar -xJf "$file" -C "$HOME/.local/node24" --strip-components=1
)
export PATH="$HOME/.local/node24/bin:$PATH"
```

For this installation, add the last line to `~/.bashrc` for future terminals. Check that `node -v` prints v24.x.

```bash
node -v
npm -v
npm run setup
npm run build
npm start
```

### Native operation

Wait for `PocketLab http://127.0.0.1:8080`. Keep the terminal open for logs. Stop with Ctrl+C and restart with `npm start`. To update, stop and back up, then run `git pull --ff-only`, `npm run setup`, `npm run build` and `npm start` in order. Use `npm.cmd` on Windows.

Optional environment variables are `PORT` for the port and `NATIVE_DATA` for a dedicated empty directory or existing native data. Never target your home or source directory. These examples use port 8090 and separate storage. Reapply the settings on each start.

```powershell
$env:PORT = "8090"
$env:NATIVE_DATA = Join-Path $HOME "PocketLabData"
npm.cmd start
```

```bash
PORT=8090 NATIVE_DATA="$HOME/PocketLabData" npm start
```

## First login and admin password

On the host, open the [player app](http://127.0.0.1:8080/), [admin panel](http://127.0.0.1:8080/admin/) and [health check](http://127.0.0.1:8080/api/health). Expect `{"ok":true}`. Substitute your port if different.

Open another terminal in the project and retrieve the generated password for your deployment. **Save it in a password manager before the first successful sign-in, which deletes the file.** Replace native-data with your NATIVE_DATA path if configured.

| Deployment | Command |
| --- | --- |
| Docker | `docker compose exec -T rooms cat /app/data/admin-password` |
| Windows native | `Get-Content .\native-data\accounts\admin-password` |
| macOS / Linux native | `cat native-data/accounts/admin-password` |

1. Choose 立即注册 and use 1–12 case-sensitive English letters and a nonblank password of 1–64 characters. Old invite codes have expired. Under 用户管理, reset old accounts to a six-digit password shown once. Duplicate names receive suffixes such as _2. Resets, bans and deletions disconnect active sessions.
2. Solo practice checks the endpoint, model and key in 模型设置. A blank key preserves the saved value. Training and review run locally without external inference. Multiplayer needs no model settings.

## Enable home LAN access

Use only on a trusted home network. Traffic uses plain HTTP. Do not forward the port to the internet. Local access is the default. Replace 192.168.1.100 with the server's IPv4 address on the home network.

| OS | Find your address |
| --- | --- |
| Windows | Run `ipconfig` in PowerShell and check the active Wi-Fi or Ethernet adapter |
| macOS | System Settings → Network → active connection → Details → TCP/IP |
| Linux | Run `ip -4 addr show scope global` and choose the physical interface, excluding Docker bridges |

### Docker

Edit `.env` in the repository root, preserving other settings. Use exactly one block for your platform.

**Windows · PowerShell**

```dotenv
LAN_IP=192.168.1.100
COMPOSE_FILE=compose.yaml;compose.lan.yaml
```

**macOS / Linux**

```dotenv
LAN_IP=192.168.1.100
COMPOSE_FILE=compose.yaml:compose.lan.yaml
```

Run `docker compose up -d --build --wait`. Remove both lines and repeat the command to disable LAN access. Update the address and rerun after an IP change.

### Native startup

Stop with Ctrl+C. Native mode reads the terminal environment and does not load Docker's .env. Use an assigned private IPv4 in 10/8, 172.16/12 or 192.168/16.

**Windows · PowerShell**

```powershell
$env:LAN_IP = "192.168.1.100"
npm.cmd start
```

After stopping, run `Remove-Item Env:LAN_IP` and then `npm.cmd start` for local-only access.

**macOS / Linux**

```bash
LAN_IP=192.168.1.100 npm start
```

Stop and run `npm start` without the prefix to return to local-only access.

### Check connectivity

Open `http://192.168.1.100:8080/` on another device on the same network. Admin pages, admin APIs, legacy APIs and /ws should return 403 via the LAN listener. Sign in, select 真人玩, enter a nickname and optional room password, confirm, then select 邀请好友. Share the server link and password separately. Guests need no account. The host can deal with two players. Late arrivals wait for the next hand. Each visit starts with 2,000 chips. Top-ups do not count as winnings.

## Backup and restore

Finish hands and stop the server first. Restarts clear sessions and live rooms. Profiles, lessons and hand history are stored separately per browser and origin. Server backups exclude those records.

Keep the entire account directory, including accounts.sqlite and model.key. Restoring only SQLite loses access to the encrypted model key. Old accounts.sqlite.v02-* snapshots may contain previous keys and invitation codes. Restrict backup access and keep backups out of Git.

### Docker · Windows / macOS / Linux

The accounts volume stores accounts, and sqlite holds the legacy game database. Start with an empty backup folder. Move previous archives before repeating this procedure. Run from the project root in PowerShell or a macOS / Linux shell.

Create a private backup directory first. On macOS or Linux run `mkdir -p "$HOME/PocketLabBackups"` and `chmod 700 "$HOME/PocketLabBackups"`. On Windows run `New-Item -ItemType Directory -Force "$HOME/PocketLabBackups"` and restrict access to the service account in Properties → Security.

```sh
docker compose stop
docker compose run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup" rooms tar -czf /backup/rooms.tgz -C /app/data .
docker compose run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup" api tar -czf /backup/api.tgz -C /app/data .
docker compose up -d --wait
```

Restore in a fresh checkout with a new Compose project name. Put both archives in PocketLabBackups under your home directory and free the default port. Build before restoring into empty volumes. Keep using `-p pocketrestore` in later commands for this example project. Never run `docker compose down -v` on volumes you need.

```sh
docker compose -p pocketrestore build
docker compose -p pocketrestore run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup:ro" rooms tar -xzf /backup/rooms.tgz -C /app/data
docker compose -p pocketrestore run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup:ro" api tar -xzf /backup/api.tgz -C /app/data
docker compose -p pocketrestore up -d --wait
```

### Native

After Ctrl+C, copy the entire native-data or custom NATIVE_DATA folder. It includes accounts and the legacy poker.sqlite. Use a new destination.

**Windows · PowerShell**

```powershell
New-Item -ItemType Directory -Force backups
Copy-Item -Recurse .\native-data .\backups\native-copy
```

**macOS / Linux**

```bash
mkdir -p backups
cp -a native-data backups/native-copy
```

Move existing native-data to a safe location before restoring. On Windows run `Copy-Item -Recurse .\backups\native-copy .\native-data`. On macOS / Linux run `cp -a backups/native-copy native-data`. Restart and verify the original login before retiring old copies.

## Troubleshooting and verification

- **Port busy** Stop the other instance or change native PORT. Do not run multiple processes against the same data folder.
- **LAN unavailable** Check IP, port, subnet and router client isolation. Check Windows private network rules, the macOS firewall or your Linux firewall. Limit access to the player port on your trusted subnet.
- **Native startup fails** Check Node version and directory permissions, then rerun setup and build. Never copy node_modules across operating systems. On Windows, restrict the local data folder to your service account.
- **Development and tests** `npm run dev` serves the development client on 5173 and uses .pocketlab for accounts. After building, run `npm test` and `node --test tests/native.test.mjs`. Set TEST_LAN_IP explicitly for LAN tests. With Chrome installed, run `npm run test:browser` and `npm run test:accounts`.

Verification covered Docker Compose on macOS, direct execution on macOS and Node.js 24 inside a Linux container. Windows and standalone Linux hosts have not been tested on physical machines.
