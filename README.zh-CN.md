# PocketLab 德州扑克训练室

[English](README.md) · 简体中文

PocketLab 是一款在浏览器中运行的德州扑克游戏，适合独自练习，也适合和家人、朋友一起组局。界面使用简体中文，游戏使用虚拟筹码。

- **单人训练**　六人桌最多有五名 AI 对手。第一手从示例翻牌局面开始，点击「下一手」即可重新发牌。你可以在「牌桌设置」中调整 AI 难度。
- **好友组局**　登录后创建真人房间，亲友可以凭链接作为访客加入。
- **牌局复盘**　在「数据分析」的「牌局记录」中按日期筛选、回看或勾选多手牌进行本地模拟。

## 用 Docker Compose 部署

先安装 Git 和 Docker Desktop，或安装带 Compose 插件的 Docker Engine。启动 Docker，确认本机 8080 端口空闲。Docker 会自动构建应用并初始化 SQLite。

```sh
git clone --branch v0.3.0 https://github.com/bulingfeng/texas-porker.git
cd texas-porker
docker compose up -d --build --wait
docker compose ps
```

打开[玩家端](http://localhost:8080)并点击「立即注册」。用户名为 1～12 位英文字母，区分大小写。密码为 1～64 个字符，不能全为空白。查看[旧版 API 状态](http://localhost:8080/api/health)。

## v0.3.0 管理后台与账号

在部署电脑上打开 [管理后台](http://localhost:8080/admin/)。首次启动会生成独立管理密码。在仓库根目录运行以下命令查看，请勿分享输出。

```sh
docker compose exec -T rooms cat /app/data/admin-password
```

首次成功登录会删除管理密码文件，请提前保存密码。升级时沿用原管理密码。
1. 旧邀请码停用。原账号保留身份和禁玩状态，重名会追加 _2 等后缀。在「用户管理」中重置密码，将一次显示的六位数字密码私下交给对应玩家。重置、禁玩和删除都会断开该账号的连接。
2. 在「模型设置」保存地址、模型名和密钥。密钥留空沿用原值。「和机器人玩」仅检查配置是否齐全，训练与复盘在本地执行，不发起外部推理。

## 邀请亲友

默认只在本机开放。在 macOS 或 Linux 上使用可信家庭局域网时，在仓库根目录的 `.env` 填入以下两行，将示例地址换成部署电脑实际的局域网 IPv4。

```dotenv
LAN_IP=192.168.1.100
COMPOSE_FILE=compose.yaml:compose.lan.yaml
```

运行 `docker compose up -d --build --wait`。这会保留本机 8080 入口，额外在选定的局域网 IP 上发布玩家端。Windows 上 COMPOSE_FILE 使用分号分隔。地址变更后需更新 LAN_IP 并重新启动。后台和旧版 API 仅在本机入口可用。使用 HTTP，勿暴露到公网。

- 登录后选择「真人玩」，填写昵称和可选房间密码。点击「确认」后在等待桌选择「邀请好友」。
- 分享链接。每位新玩家单独验证口令，链接中不含密码。房主在至少两人入座后发牌，中途加入的玩家等待下一手。
- 每次入桌初始 2,000 积分，各手延续余额。可在等待或结算后补分，补分不计盈亏。

## 数据保存与日常维护

| 数据 | 保存位置 |
| --- | --- |
| 账号、模型配置及管理密码校验值 | accounts 卷中的 accounts.sqlite 和 model.key。重启需重新登录。 |
| 个人资料、牌局记录、课程进度 | 浏览器本地存储。不同浏览器、主机名或端口的记录相互独立。 |
| 正在进行的好友房间 | `rooms` 进程内存。重启该服务会结束当前牌局。 |
| 旧版双人接口的访客、房间和筹码流水 | Docker 命名卷 `sqlite`，容器内路径为 `/app/data/poker.sqlite`。与浏览器训练记录分开保存。 |

升级会在 accounts 卷内生成旧库快照 `accounts.sqlite.v02-*`，可能含旧密钥和邀请码。请保护整个卷，备份时保留 model.key。回退前停止服务并另存现有卷，在独立卷恢复旧库和原管理密码文件，再切回旧版本。回退会丢失升级后新增的数据。

在仓库根目录执行以下命令。

| 操作 | 命令 |
| --- | --- |
| 查看最近的日志 | `docker compose logs --tail=100 web rooms api` |
| 停止服务并保留数据库 | `docker compose down` |
| 更新版本 | 先执行 `git pull --ff-only`，再执行 `docker compose up -d --build --wait` |

需要保留 SQLite 数据时，请勿使用 `docker compose down -v`，该参数会删除数据卷。

## 不用 Docker 进行本地开发

准备 Node.js 24 或 26 和 npm，在克隆好的仓库根目录运行以下命令。

```sh
npm run setup
npm run dev
```

打开 [Vite 开发入口](http://localhost:5173)。房间服务使用 5181 端口，旧版 API 使用 3000 端口。开发后台位于 http://localhost:5173/admin/ ，密码保存在 .pocketlab/admin-password。旧版 API 的本地 SQLite 文件默认为 `data/poker.sqlite`，可以通过环境变量 `SQLITE_PATH` 指定其他路径。

运行 `npm test` 和 `npm run build` 测试并构建。安装 Google Chrome 后，运行 `npm run test:browser` 验证隔离环境的双人房间。

运行 `npm run test:accounts` 在隔离环境验证后台和注册用户流程。
