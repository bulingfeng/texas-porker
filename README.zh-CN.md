# PocketLab 德州扑克训练室

[English](README.md) · 简体中文

PocketLab 是一款在浏览器中运行的德州扑克游戏，适合独自练习，也适合和家人、朋友一起组局。界面使用简体中文，游戏使用虚拟筹码。

- **单人训练**　六人桌最多有五名 AI 对手。第一手从示例翻牌局面开始，点击「下一手」即可重新发牌。你可以在「牌桌设置」中调整 AI 难度。
- **好友组局**　登录后创建真人房间，亲友可以凭链接作为访客加入。
- **牌局复盘**　在「数据分析」的「牌局记录」中按日期筛选、回看或勾选多手牌进行本地模拟。

## 两种服务器部署方式

任选一条路线。两者都提供完整玩家端、管理后台、实时好友桌、旧版 API 和 SQLite，无需安装 PostgreSQL、Redis 或单独的数据库服务。玩家只需浏览器。

| 服务器 | Docker Compose | 原生运行 |
| --- | --- | --- |
| Windows | Docker Desktop，WSL 2 + Linux 容器 | Node.js 24，PowerShell |
| macOS | Docker Desktop，按芯片选择安装包 | Node.js 24，终端 |
| Linux | Docker Engine 和 Compose 插件 | Node.js 24，Bash |

默认都占用本机 8080 端口，数据各自独立。切换方式不会自动迁移账号。下文假设从新目录开始，已有项目请直接进入仓库根目录并先备份。

### 1. 获取 v0.3.0 代码

- **Windows** 安装 [Git for Windows](https://git-scm.com/download/win)，重新打开 PowerShell。
- **macOS** 在终端运行 `git --version`，按提示安装开发者命令行工具。
- **Linux** 以下命令以 Ubuntu / Debian 为例，先安装 Git 和下载工具。

```bash
sudo apt update
sudo apt install -y git curl ca-certificates xz-utils
```

三个平台执行以下命令。其余命令都在含有 `compose.yaml` 和 `package.json` 的目录执行。

```sh
git clone --branch v0.3.0 https://github.com/bulingfeng/texas-porker.git
cd texas-porker
```

## 方式 A · Docker 部署

### Windows

在受支持的 Windows 10/11 上开启虚拟化。以管理员身份打开 PowerShell，首次安装 WSL 时运行 `wsl --install`，按提示重启，然后运行 `wsl --update`。按照 [Docker Windows 安装指南](https://docs.docker.com/desktop/setup/install/windows-install/)安装并启动 Docker Desktop，选择 WSL 2 后端及 Linux 容器。回到普通 PowerShell，进入项目目录。Windows Server 不支持 Docker Desktop，可选择下面的原生方式，或在 Linux 虚拟机中按 Linux 步骤部署。

### macOS

运行 `uname -m`。如果输出为 `arm64`，选择 Apple Silicon 包，`x86_64` 选择 Intel 包。按 [Docker macOS 安装指南](https://docs.docker.com/desktop/setup/install/mac-install/)安装，打开 Docker.app，等待引擎就绪。

### Linux

按发行版指南配置 Docker 官方软件源，参见 [Ubuntu](https://docs.docker.com/engine/install/ubuntu/) 或 [Debian](https://docs.docker.com/engine/install/debian/)。完成软件源配置后运行以下命令。若当前用户没有 Docker 权限，后续每条 `docker` 命令前加 `sudo`。

```bash
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

### 三个平台通用的启动与管理命令

```sh
docker version
docker compose version
docker compose up -d --build --wait
docker compose ps
```

首次运行会下载镜像、构建并初始化两个持久卷。确认 web、api、rooms 均在运行，再打开 [玩家端](http://127.0.0.1:8080/)。可以关闭终端，Docker 引擎需保持运行。

| 操作 | 命令 |
| --- | --- |
| 查看日志 | `docker compose logs --tail=100 web rooms api` |
| 停止并保留数据 | `docker compose stop` |
| 再次启动 | `docker compose up -d --wait` |
| 重启 | `docker compose restart` |
| 更新 | 备份后执行 `git pull --ff-only`，再执行 `docker compose up -d --build --wait` |

## 方式 B · 直接在系统上运行

建议使用最新 Node.js 24.x 和随附的 npm。原生模式在一个 Node 进程中提供构建后的网页、后台、房间和旧版接口，无需 Docker、WSL 或 Nginx。以普通用户运行，安装时保留开发依赖供构建使用。

### Windows · PowerShell

从 [Node.js 下载页](https://nodejs.org/en/download)选择 24.x Windows 安装包，勾选 npm 和 PATH，安装后重新打开 PowerShell。进入项目目录，执行下列命令。`npm.cmd` 可避免 PowerShell 脚本执行策略影响。

```powershell
node -v
npm.cmd -v
npm.cmd run setup
npm.cmd run build
npm.cmd start
```

### macOS · Terminal

从 [Node.js 下载页](https://nodejs.org/en/download)安装 24.x 的 macOS .pkg，或在已有版本管理器中选择 24.x。重新打开终端并进入项目目录。

```bash
node -v
npm -v
npm run setup
npm run build
npm start
```

### Linux · Bash

已有 Node.js 24 可直接执行第二段。以下示例将 [Node.js 24 官方二进制包](https://nodejs.org/dist/latest-v24.x/)安装到当前用户目录，适用于 x86_64 或 ARM64 的 Ubuntu / Debian。先确认目标目录未被其他软件占用。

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

若使用上面的安装方式，将最后一行追加到 `~/.bashrc` 供后续终端使用。确认 `node -v` 显示 v24.x。

```bash
node -v
npm -v
npm run setup
npm run build
npm start
```

### 原生方式的日常使用

看到 `PocketLab http://127.0.0.1:8080` 后访问玩家端。终端显示日志，保持窗口开启。按 Ctrl+C 停止，再次运行只需 `npm start`。升级前停服并备份，然后依次执行 `git pull --ff-only`、`npm run setup`、`npm run build` 和 `npm start`。Windows 下用 `npm.cmd`。

可选环境变量 `PORT` 更改端口，`NATIVE_DATA` 指定空的专用目录或已有原生数据库目录。切勿指向主目录或代码目录。以下示例使用 8090 和独立数据目录。每次启动都需使用相同设置。

```powershell
$env:PORT = "8090"
$env:NATIVE_DATA = Join-Path $HOME "PocketLabData"
npm.cmd start
```

```bash
PORT=8090 NATIVE_DATA="$HOME/PocketLabData" npm start
```

## 首次访问与管理员密码

在服务器本机访问 [玩家端](http://127.0.0.1:8080/)、[管理后台](http://127.0.0.1:8080/admin/) 和 [健康检查](http://127.0.0.1:8080/api/health)。健康检查应返回 `{"ok":true}`。自定义端口时把 8080 换成实际值。

在第二个终端进入项目目录，按部署方式读取随机初始密码。**首次登录前请将它保存到密码管理器，登录成功后文件会自动删除。** 配置了 NATIVE_DATA 时请替换下面的 native-data 路径。

| 部署方式 | 命令 |
| --- | --- |
| Docker | `docker compose exec -T rooms cat /app/data/admin-password` |
| Windows 原生 | `Get-Content .\native-data\accounts\admin-password` |
| macOS / Linux 原生 | `cat native-data/accounts/admin-password` |

1. 玩家在「立即注册」创建账号，用户名为 1～12 个英文字母，区分大小写。密码为 1～64 个字符且不能全为空白。旧邀请码停用，管理员可在「用户管理」为旧账号重置六位数字密码，重名账号会追加 _2 等后缀。重置、禁玩和删除会断开该账号的连接。
2. 「和机器人玩」会检查后台「模型设置」的地址、模型名及密钥。留空密钥会保留原值。训练和复盘在本地计算，不调用外部推理。真人房间无需配置模型。

## 开启家庭局域网访问

仅在可信家庭网络使用。当前是明文 HTTP，请勿做公网端口映射。默认只监听本机。查询服务器所连家庭网络的 IPv4，将下面的 192.168.1.100 换成该地址。

| 系统 | 查询地址 |
| --- | --- |
| Windows | PowerShell 运行 `ipconfig`，查看正在使用的 WLAN 或以太网适配器 |
| macOS | 系统设置 → 网络 → 已连接网络 → 详细信息 → TCP/IP |
| Linux | `ip -4 addr show scope global`，选择实际网卡，忽略 docker0 和虚拟网桥 |

### Docker

编辑仓库根目录的 `.env`，保留其他配置。按平台选择一段，不要同时填写两段。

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

执行 `docker compose up -d --build --wait`。关闭局域网访问时移除以上两行，再执行同一命令。地址变化后更新配置并重新运行。

### 原生启动

按 Ctrl+C 停止原进程。原生模式从终端环境取值，不自动读取 Docker 的 .env。使用本机实际拥有的 10.x、172.16～31.x 或 192.168.x 私网地址。

**Windows · PowerShell**

```powershell
$env:LAN_IP = "192.168.1.100"
npm.cmd start
```

停止后执行 `Remove-Item Env:LAN_IP`，再用 `npm.cmd start` 恢复仅本机访问。

**macOS / Linux**

```bash
LAN_IP=192.168.1.100 npm start
```

停止后直接运行 `npm start` 恢复仅本机访问。

### 验证

另一台设备连接同一网络并打开 `http://192.168.1.100:8080/`。后台、管理 API、旧版 API 和 /ws 在局域网入口应返回 403。房主登录后选「真人玩」，输入昵称和可选密码，确认后点击「邀请好友」。链接使用服务器地址，口令单独分享。访客无需注册。两人入座后房主发牌，中途加入等下一手。每次入桌初始 2,000 分，补分不计盈亏。

## 备份与恢复

先结束牌局并停服。重启会清除会话和临时房间。个人资料、课程和牌局记录由玩家浏览器保存，切换主机名、端口或浏览器后相互独立。服务器备份不含这些记录。

保存整个账号目录，包括 accounts.sqlite 和 model.key。仅复制数据库会导致模型密钥无法解密。旧版升级快照 accounts.sqlite.v02-* 可能含旧密钥和邀请码。限制备份访问权限，不要上传到 Git。

### Docker · Windows / macOS / Linux

账号在 accounts 卷，旧版牌局数据库在 sqlite 卷。先创建空的备份目录，重复备份前移走旧文件。以下命令在项目根目录执行。Windows 使用 PowerShell，macOS / Linux 使用终端。

先创建私有备份目录。macOS 或 Linux 执行 `mkdir -p "$HOME/PocketLabBackups"` 和 `chmod 700 "$HOME/PocketLabBackups"`。Windows 执行 `New-Item -ItemType Directory -Force "$HOME/PocketLabBackups"`，通过文件夹属性 → 安全，将访问权限限制为服务运行账号。

```sh
docker compose stop
docker compose run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup" rooms tar -czf /backup/rooms.tgz -C /app/data .
docker compose run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup" api tar -czf /backup/api.tgz -C /app/data .
docker compose up -d --wait
```

恢复时使用新目录和独立 Compose 项目名，在主目录的 PocketLabBackups 下放入这两个归档，确保默认端口空闲。先构建，再还原到空卷。若沿用以下示例项目名，后续管理命令也要带 `-p pocketrestore`。不要对需保留的卷执行 `docker compose down -v`。

```sh
docker compose -p pocketrestore build
docker compose -p pocketrestore run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup:ro" rooms tar -xzf /backup/rooms.tgz -C /app/data
docker compose -p pocketrestore run --rm -T --no-deps --user root -v "${HOME}/PocketLabBackups:/backup:ro" api tar -xzf /backup/api.tgz -C /app/data
docker compose -p pocketrestore up -d --wait
```

### 原生方式

按 Ctrl+C 停服后，完整复制 native-data 或指定的 NATIVE_DATA。默认目录含 accounts 子目录和旧版 poker.sqlite。以下示例要求目标目录尚不存在。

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

恢复时先把现有 native-data 移到安全位置，再把备份复制回原位置。Windows 执行 `Copy-Item -Recurse .\backups\native-copy .\native-data`，macOS / Linux 执行 `cp -a backups/native-copy native-data`。启动后验证原账号能登录再清理旧副本。

## 常见问题与验证

- **端口冲突**　先停止另一个实例，或按原生配置修改 PORT。请勿让多个进程共用同一数据目录。
- **局域网无法连接**　确认 IP、端口、同一子网及路由器未启用客户端隔离。检查 Windows 专用网络、macOS 防火墙或 Linux 防火墙，仅允许可信子网访问玩家端口。
- **原生启动失败**　检查 Node 版本和目录权限，重新执行 setup 和 build。不要跨系统复制 node_modules。Windows 下将数据放在仅运行账号可访问的本地目录。
- **开发与测试**　`npm run dev` 供开发调试使用，玩家入口为 5173，开发账号保存在 .pocketlab。构建后执行 `npm test` 和 `node --test tests/native.test.mjs`。需要局域网测试时显式设置 TEST_LAN_IP。安装 Chrome 后可运行 `npm run test:browser` 和 `npm run test:accounts`。

验证范围包括 macOS 上的 Docker Compose、macOS 原生运行，以及 Linux 容器内的 Node.js 24 直接运行。Windows 和独立 Linux 主机尚未实机验收。
