# PocketLab Texas Hold’em

English · [简体中文](README.zh-CN.md)

**Got an invitation?** Join the host’s Wi-Fi, open the link and enter a nickname. Ask the host for the room password if prompted. You don’t need to install anything.

**Hosting a game?** Pick one computer and keep it on while you play. Learn the rules, practise alone against bots or play at a table for 2–6 people. PocketLab uses virtual chips and the game interface is in Simplified Chinese.

## 1. Download the game

1. [Download PocketLab v0.3.0 (ZIP)](https://github.com/bulingfeng/texas-porker/archive/refs/heads/v0.3.0.zip).
2. On Windows, right-click and choose **Extract All**. On Mac, double-click the ZIP. On Linux, right-click and choose **Extract Here**.
3. Open the extracted folder until you see both `package.json` and `compose.yaml`. This is your **game folder**.

Already installed? Keep the same folder and startup method and skip to step 4. Switching either can give you a separate set of accounts.

## 2. Choose one way to start

For a first installation, choose **A**. If you already have Docker, choose **B**. Open just one section below.

**Copy one line at a time, press Enter and wait for it to finish before entering the next line.** The first download may take a few minutes.

<details>
<summary><b>A · Windows without Docker</b></summary>

1. On the [Node.js download page](https://nodejs.org/en/download), choose **24.x, Windows, .msi**. Open the installer and accept the defaults.
2. Open the game folder in File Explorer. Click the address bar, type `powershell` and press Enter.
3. Run these commands in the new window.

```powershell
npm.cmd run setup
npm.cmd run build
npm.cmd start
```

When you see `PocketLab http://127.0.0.1:8080`, **leave this window open** and go to step 3.

</details>

<details>
<summary><b>A · Mac without Docker</b></summary>

1. On the [Node.js download page](https://nodejs.org/en/download), choose **24.x, macOS, .pkg**. Double-click the installer and follow the prompts.
2. In Finder, right-click the game folder and choose **New Terminal at Folder**. Look under **Services** if needed.
3. Run these commands in Terminal.

```bash
npm run setup
npm run build
npm start
```

When you see `PocketLab http://127.0.0.1:8080`, **leave this window open** and go to step 3.

</details>

<details>
<summary><b>A · Linux without Docker (Ubuntu 24.04 Desktop)</b></summary>

Right-click inside the game folder and choose **Open in Terminal**. Skip the first line if you have Node.js 24. If prompted for your computer password, type it and press Enter. It won’t appear on screen.

```bash
sudo snap install node --classic --channel=24/stable
node -v
npm run setup
npm run build
npm start
```

Check that `node -v` starts with `v24`. When you see `PocketLab http://127.0.0.1:8080`, leave the window open and go to step 3. [Node.js for other Linux distributions](https://nodejs.org/en/download).

</details>

<details>
<summary><b>B · Docker on Windows, Mac or Linux</b></summary>

Follow just the row for your computer.

| System | Install Docker and open a terminal |
| --- | --- |
| Windows 10/11 | Install and open [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/). Enable WSL 2 when prompted and use Linux containers. In the game folder’s address bar, type `powershell` and press Enter. For Windows Server, use A. |
| Mac | In **About This Mac**, check your chip. Choose Apple Silicon for M-series or Intel for Intel Macs. Install and open [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/). Right-click the game folder and choose **New Terminal at Folder**. |
| Ubuntu 24.04 | Open a terminal in the game folder. For a new installation run `sudo apt update`, then `sudo apt install -y docker.io docker-compose-v2`, then `sudo systemctl enable --now docker`. [Other Linux distributions](https://docs.docker.com/engine/install/). |

On Windows or Mac, wait for Docker to start and run this command.

```sh
docker compose up -d --build --wait
```

On Ubuntu, run this command.

```bash
sudo docker compose up -d --build --wait
```

When the command finishes without errors, continue to step 3. You can close the terminal. Keep Docker running.

</details>

## 3. Open the game

On the same computer, open [http://127.0.0.1:8080](http://127.0.0.1:8080/). The **登录组局** sign-in screen means it worked. Existing players can sign in as usual.

**New players need a six-digit invitation code.**

1. On the host computer, open the [admin panel](http://127.0.0.1:8080/admin/#invites). For the initial password, expand the admin instructions below.
2. Choose 邀请用户 → 生成邀请码 → 复制邀请码. Send the code privately to one player. It appears only once. If lost, revoke the invitation by reference and generate a new one.
3. The player selects 立即注册 and enters a username (1–12 English letters), password and invitation code. Registration signs them in and uses up the code.

- **Learn** Choose 新手学打牌 for a guided hand, blinds and scoring.
- **Play with friends** Only people take seats. Enable home network access below first.
- **Practise solo** Choose 和机器人玩. You’re the only human. If prompted for model settings, open the admin instructions below.

Choose the small and big blinds before starting training or creating a room. The options are **10/20** (default), **50/100** and **100/200**. Each player starts with 2,000 chips. The blinds stay fixed until you open a new table.

<details>
<summary><b>How can someone join from a phone?</b></summary>

1. Connect both devices to the same trusted home network. Don’t expose the game to the internet.
2. Find your computer’s IPv4 address. On Windows, run `ipconfig` and check the active adapter. On Mac, open **System Settings → Network → your connection → Details → TCP/IP**. On Linux, run `hostname -I` and use the home network address.
3. Finish any active hand. For A, press Ctrl+C. For B, keep Docker open. Replace `192.168.1.100` with your address and **run only the matching row**.

| Method | Run in the game folder |
| --- | --- |
| A · Windows | `$env:LAN_IP="192.168.1.100"; npm.cmd start` |
| A · Mac / Linux | `LAN_IP=192.168.1.100 npm start` |
| B · Windows | `$env:LAN_IP="192.168.1.100"; docker compose -f compose.yaml -f compose.lan.yaml up -d --wait` |
| B · Mac | `LAN_IP=192.168.1.100 docker compose -f compose.yaml -f compose.lan.yaml up -d --wait` |
| B · Ubuntu | `sudo env LAN_IP=192.168.1.100 docker compose -f compose.yaml -f compose.lan.yaml up -d --wait` |

4. On the phone, open `http://192.168.1.100:8080/` using your actual address. Look for the sign-in page.
5. On the computer, choose 真人玩, enter a nickname and optionally set a room password. Click 确认, then 邀请好友. Send the link and password separately. Players must sign in or register before joining. A registration code is separate from the room password. With two or more people seated, the host can click 开始发牌.

</details>

<details>
<summary><b>How do I open the admin panel, invite players or set up bots?</b></summary>

Open a second terminal in the game folder. Use the matching command to see the initial password. **Save it before signing in. The password file is deleted after the first successful login.**

| Method | Show initial password |
| --- | --- |
| A · Windows | `Get-Content .\native-data\accounts\admin-password` |
| A · Mac / Linux | `cat native-data/accounts/admin-password` |
| B · Windows / Mac | `docker compose exec -T rooms cat /app/data/admin-password` |
| B · Ubuntu | `sudo docker compose exec -T rooms cat /app/data/admin-password` |

Open the [admin panel](http://127.0.0.1:8080/admin/) on the host computer. Choose 模型设置, enter your provider’s address, model name and API key, then save and return to the game. Lessons and human-only rooms don’t require these settings.

DeepSeek and OpenAI work by default. Enter `https://api.deepseek.com` or `https://api.openai.com`. For other compatible services, set `MODEL_ALLOWED_HOSTS` to a comma-separated list of trusted public HTTPS hostnames before starting the server. Re-enter the key when changing the endpoint.

Each bot turn sends that bot’s own cards and public table information to the provider. Usage charges may apply, including during fast-forward. If a request fails, takes longer than eight seconds, or returns an invalid move, the bot checks if possible or folds. A notice appears at the table.

</details>

## 4. Stop and play again

Finish the hand first. Stopping closes active rooms. Reopen a terminal in the original game folder. **To invite friends again, use the home network command above.**

| Method | Stop | Start again |
| --- | --- | --- |
| A · Windows | Ctrl+C | `npm.cmd start` |
| A · Mac / Linux | Ctrl+C | `npm start` |
| B · Windows / Mac | `docker compose stop` | `docker compose up -d --wait` |
| B · Ubuntu | `sudo docker compose stop` | `sudo docker compose up -d --wait` |

<details>
<summary><b>What if it won’t open?</b></summary>

- Missing `package.json` or `compose.yaml`? Open the folder containing both files and start a terminal there.
- Command not found? Reopen the terminal after installing Node.js or Docker. Check that Docker is running if you chose B.
- Port `8080` busy? Try opening the game first. It may already be running. Only run one method at a time.
- Phone can’t connect? Don’t share `127.0.0.1`. Check for guest Wi-Fi, a changed computer address or a firewall blocking the game on your home network.

</details>

<details>
<summary><b>How do I back up or update?</b></summary>

Stop the game first. For A, copy the entire `native-data` folder to a safe place. For B, follow the [Docker backup and restore steps](https://github.com/bulingfeng/texas-porker/blob/45d9480e24eaa26118169e90295a9b5171c4de3f/README.md#backup-and-restore). Clearing browser site data erases lesson progress and hand history.

To update, unzip the new version into a temporary folder. Copy its contents into the original game folder, replacing matching files. Keep your original `native-data` and `.env` if present. Repeat the setup and startup commands for your method in step 2. Check that your original account works and keep the backup safe.

</details>
