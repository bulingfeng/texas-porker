# PocketLab 德州扑克训练室

[English](README.md) · 简体中文

PocketLab 是一款在浏览器中运行的德州扑克游戏，适合独自练习，也适合和家人、朋友一起组局。界面使用简体中文，游戏使用虚拟筹码。

- **单人训练**　六人桌最多有五名 AI 对手。第一手从示例翻牌局面开始，点击「下一手」即可重新发牌。你可以在「牌桌设置」中调整 AI 难度。
- **好友组局**　创建实时房间，选择只坐真人，或让 AI 补齐空座。
- **牌局复盘**　在「牌局记录」中回看每一步操作，勾选牌局后可让 AI 教练模拟胜率。教练在浏览器本地运行，无需外部 API 密钥。你还可以通过「数据分析」和「课程教学」继续练习。

## 用 Docker Compose 部署

先安装 Git 和 Docker Desktop，或安装带 Compose 插件的 Docker Engine。启动 Docker，确认本机 8080 端口空闲。Docker 会自动构建应用并初始化 SQLite。

```sh
git clone https://github.com/bulingfeng/texas-porker.git
cd texas-porker
docker compose up -d --build --wait
docker compose ps
```

打开 [玩家端](http://localhost:8080)，点击「访客组局」可直接创建或加入好友房间。完整训练功能通过个人邀请码注册或登录。旧版双人 [API 健康检查](http://localhost:8080/api/health) 应返回 `{"ok":true}`。

## v0.2.0 管理后台与账号

在部署电脑上打开 [管理后台](http://localhost:8080/admin/)。首次启动会生成独立管理密码。在仓库根目录运行以下命令查看，请勿分享输出。

```sh
docker compose exec -T rooms cat /app/data/admin-password
```

1. 进入「邀请用户」生成个人邀请码，私下发给对应玩家。首次输入邀请码后填写昵称，完成注册后才会出现在「用户管理」。以后凭原码登录。
2. 「用户管理」支持搜索、禁玩、解禁和删除。禁玩或删除会断开对应账号的会话。删除后原邀请码永久失效。访客无需登录，按账号禁玩无法阻止匿名访问。
3. 「模型设置」保存地址、模型名和密钥，留空密钥会保留原值。当前仅保存配置，不会请求外部模型。请保护数据卷，配置存于本地，未加密。

## 邀请亲友和接手 AI

默认只在本机开放。在 macOS 或 Linux 上使用可信家庭局域网时，在仓库根目录的 `.env` 填入以下两行，将示例地址换成部署电脑实际的局域网 IPv4。

```dotenv
LAN_IP=192.168.1.100
COMPOSE_FILE=compose.yaml:compose.lan.yaml
```

运行 `docker compose up -d --build --wait`。这会保留本机 8080 入口，额外在选定的局域网 IP 上发布玩家端。Windows 上 COMPOSE_FILE 使用分号分隔。地址变更后需更新 LAN_IP 并重新启动。后台和旧版 API 仅在本机入口可用。使用 HTTP，勿暴露到公网。

- 房主在「访客组局」或训练桌「邀请好友」中选择空座安排，按需输入房间密码，点击「创建并邀请」。房间密码留空即可免密入房。
- 分享服务器生成的房间链接。每人都要单独验证房间密码，密码不放入链接。房间链接和个人邀请码用途不同。
- 新玩家自动接手仍能行动的 AI 的两张底牌、筹码和本手输赢，按原顺序行动。无人可替换时按剩余容量候座或提示满员。托管中的真人座位保留至本手结束。

## 数据保存与日常维护

| 数据 | 保存位置 |
| --- | --- |
| 注册用户、邀请码、模型配置及管理密码 | accounts 卷中的 accounts.sqlite 和 admin-password。重启需重新登录。 |
| 个人资料、牌局记录、课程进度 | 浏览器本地存储。不同浏览器、主机名或端口的记录相互独立。 |
| 正在进行的好友房间 | `rooms` 进程内存。重启该服务会结束当前牌局。 |
| 旧版双人接口的访客、房间和筹码流水 | Docker 命名卷 `sqlite`，容器内路径为 `/app/data/poker.sqlite`。与浏览器训练记录分开保存。 |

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

另开终端运行 `npm test` 执行自动化测试，运行 `npm run build` 检查类型并构建前端。安装 Google Chrome 后，在 macOS 或 Linux 终端运行 `POKER_URL=http://localhost:5173 npm run test:browser` 验证开发入口。未设置 `POKER_URL` 时，浏览器测试默认访问 Docker 的 8080 入口。

运行 `npm run test:accounts` 在隔离环境验证后台和注册用户流程。
