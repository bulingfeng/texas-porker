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

打开 [PocketLab 训练室](http://localhost:8080)，首页应直接显示 AI 训练桌。三个服务分别是 `web`（Nginx 和 React 前端）、`rooms`（WebSocket 好友房间）和 `api`（旧版双人接口）。访问 [API 健康检查](http://localhost:8080/api/health) 应返回 `{"ok":true}`。

想用一台电脑试试多人对局，可以点击「邀请好友」→「创建并邀请」，复制链接到浏览器无痕窗口，点击「加入房间」。然后回到房主窗口，点击「开始发牌」。

## 邀请同一家庭网络里的亲友

默认只有部署游戏的电脑能访问。要让其他设备加入，先查到这台电脑的局域网 IPv4 地址，再在 `compose.yaml` 同级目录新建或编辑 `.env` 文件。把下面**两处示例 IP** 都换成实际地址。

```dotenv
WEB_BIND=192.168.1.100
ROOM_ALLOWED_HOSTS=192.168.1.100:8080
```

1. 等当前牌局结束后，保存文件并运行 `docker compose up -d --wait`。
2. 房主用实际地址打开 `http://192.168.1.100:8080`，再创建房间。邀请链接会使用浏览器地址栏中的地址。
3. 将链接发给同一局域网里的亲友。如果对方无法访问，检查主机防火墙是否允许局域网设备连接 TCP 8080 端口，以及 Wi-Fi 是否开启了设备隔离。

这套 HTTP 配置仅适合可信局域网。要恢复仅本机访问，删除上述两项设置，再运行一次 `docker compose up -d --wait`。

## 数据保存与日常维护

| 数据 | 保存位置 |
| --- | --- |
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

打开 [Vite 开发入口](http://localhost:5173)。房间服务使用 5181 端口，旧版 API 使用 3000 端口。本地 SQLite 文件默认为 `data/poker.sqlite`，可以通过环境变量 `SQLITE_PATH` 指定其他路径。

另开终端运行 `npm test` 执行自动化测试，运行 `npm run build` 检查类型并构建前端。安装 Google Chrome 后，在 macOS 或 Linux 终端运行 `POKER_URL=http://localhost:5173 npm run test:browser` 验证开发入口。未设置 `POKER_URL` 时，浏览器测试默认访问 Docker 的 8080 入口。
