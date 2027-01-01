# PocketLab 德州扑克

[English](README.md) · 简体中文

**朋友发了邀请链接？** 和房主连上同一个 Wi-Fi，打开链接，填昵称就能入座。有房间密码就问房主。你不用安装任何东西。

**想自己开一桌？** 选一台电脑运行游戏，玩的时候保持开机。你可以先学规则、独自和机器人练习，或和亲友一起玩（每桌共 2～6 人）。全程使用虚拟积分。

## 1. 下载游戏

1. [点击下载 PocketLab v0.3.0（ZIP）](https://github.com/bulingfeng/texas-porker/archive/refs/heads/v0.3.0.zip)。
2. Windows 右键选「全部解压」，Mac 双击压缩包，Linux 右键选「提取到此处」。
3. 打开解压后的文件夹，直到能同时看到 `package.json` 和 `compose.yaml`。下文的「游戏文件夹」就是这里。

已经安装过？沿用原文件夹和启动方式，直接看第 4 步。换文件夹或换启动方式，可能会找不到原来的账号。

## 2. 选一种启动方式

第一次使用，建议选 **A 直接运行**。电脑已经装好 Docker 就选 **B**。只展开适合你的一项。

复制命令时，**一次复制一行，按回车，等它运行完再输入下一行**。第一次下载需要一点时间。

<details>
<summary><b>A · Windows 直接运行</b></summary>

1. 在 [Node.js 下载页](https://nodejs.org/en/download)选择 **24.x、Windows、.msi**，双击安装包，按默认选项安装。
2. 打开游戏文件夹，点击顶部地址栏，输入 `powershell`，按回车。
3. 在弹出的窗口里运行以下命令。

```powershell
npm.cmd run setup
npm.cmd run build
npm.cmd start
```

看到 `PocketLab http://127.0.0.1:8080` 就好了。**不要关这个窗口**，接着看第 3 步。

</details>

<details>
<summary><b>A · Mac 直接运行</b></summary>

1. 在 [Node.js 下载页](https://nodejs.org/en/download)选择 **24.x、macOS、.pkg**，双击安装包，按提示安装。
2. 在访达里右键点击游戏文件夹，选「在文件夹位置新建终端窗口」。如果没看到，展开「服务」菜单。
3. 在终端里运行以下命令。

```bash
npm run setup
npm run build
npm start
```

看到 `PocketLab http://127.0.0.1:8080` 就好了。**不要关这个窗口**，接着看第 3 步。

</details>

<details>
<summary><b>A · Linux 直接运行（以 Ubuntu 24.04 桌面版为例）</b></summary>

打开游戏文件夹，在空白处右键选「在终端中打开」。已安装 Node.js 24 可跳过第一行。若提示输入电脑密码，输入后按回车，屏幕上不会显示密码。

```bash
sudo snap install node --classic --channel=24/stable
node -v
npm run setup
npm run build
npm start
```

`node -v` 应显示 `v24` 开头的版本号。看到 `PocketLab http://127.0.0.1:8080` 后保持窗口开启，继续第 3 步。[其他 Linux 系统安装 Node.js](https://nodejs.org/en/download)。

</details>

<details>
<summary><b>B · 用 Docker 启动（Windows、Mac、Linux）</b></summary>

只看自己系统对应的一行。

| 系统 | 安装并打开命令窗口 |
| --- | --- |
| Windows 10/11 | 安装并打开 [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/)，按提示启用 WSL 2 并使用 Linux 容器。打开游戏文件夹，在地址栏输入 `powershell`，按回车。Windows Server 请用方式 A。 |
| Mac | 在「关于本机」查看芯片。M 系列选 Apple Silicon，Intel 选 Intel。安装并打开 [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/)，右键游戏文件夹，选「在文件夹位置新建终端窗口」。 |
| Ubuntu 24.04 | 在游戏文件夹里右键打开终端。首次安装依次运行 `sudo apt update`、`sudo apt install -y docker.io docker-compose-v2`、`sudo systemctl enable --now docker`。[其他 Linux 系统](https://docs.docker.com/engine/install/)。 |

等 Docker 启动完，Windows 和 Mac 运行下面这行。

```sh
docker compose up -d --build --wait
```

Ubuntu 运行这一行。

```bash
sudo docker compose up -d --build --wait
```

命令运行完、没有报错，就可以继续第 3 步。可以关掉命令窗口，保持 Docker 运行。

</details>

## 3. 打开游戏

在刚才那台电脑上打开 [http://127.0.0.1:8080](http://127.0.0.1:8080/)。看到「登录组局」就说明启动成功了。已有账号直接登录。

**第一次注册需要管理员发的 6 位数字邀请码。**

1. 管理员在运行游戏的电脑上打开 [管理后台](http://127.0.0.1:8080/admin/#invites)。首次登录请展开下方的后台说明查看初始密码。
2. 点「邀请用户」→「生成邀请码」→「复制邀请码」，私下发给一位新玩家。邀请码只显示一次，丢失可按邀请编号撤销后重发。
3. 新玩家点「立即注册」，填写用户名、密码和邀请码。用户名用 1 到 12 个英文字母。注册成功后自动登录，邀请码立即失效。

- **第一次玩**　选「新手学打牌」，跟着示例打一手，学会看大小盲和算积分。
- **和亲友玩**　只有真人入座，不会用机器人补位。先按下方说明开启家庭网络访问。
- **自己练习**　选「和机器人玩」。只有你一名真人。如果提示配置模型，展开下面的后台说明。

开训练桌或创建好友房时，可以选择小盲 / 大盲。三档分别是 **10/20、50/100、100/200**。默认 10/20，每人起始 2,000 筹码。同桌下一手沿用原档位，换档需新开桌。

<details>
<summary><b>怎么让家人的手机加入？</b></summary>

1. 手机和电脑连同一个家庭网络。只在可信网络使用，不要把游戏开放到公网。
2. 找到电脑的 IPv4 地址。Windows 运行 `ipconfig`，看正在连接的网卡。Mac 打开「系统设置 → 网络 → 当前连接 → 详细信息 → TCP/IP」。Linux 运行 `hostname -I`，选家庭网络的地址。
3. 先结束牌局。方式 A 按 Ctrl+C 停止，方式 B 保持 Docker 开启。把下面的 `192.168.1.100` 换成刚查到的地址，**只运行对应的一行**。

| 启动方式 | 在游戏文件夹里运行 |
| --- | --- |
| A · Windows | `$env:LAN_IP="192.168.1.100"; npm.cmd start` |
| A · Mac / Linux | `LAN_IP=192.168.1.100 npm start` |
| B · Windows | `$env:LAN_IP="192.168.1.100"; docker compose -f compose.yaml -f compose.lan.yaml up -d --wait` |
| B · Mac | `LAN_IP=192.168.1.100 docker compose -f compose.yaml -f compose.lan.yaml up -d --wait` |
| B · Ubuntu | `sudo env LAN_IP=192.168.1.100 docker compose -f compose.yaml -f compose.lan.yaml up -d --wait` |

4. 用手机打开 `http://192.168.1.100:8080/`，记得也换掉示例地址。看到登录页就可以了。
5. 房主在电脑上选「真人玩」，填昵称，按需设密码，点「确认 → 邀请好友」。把链接发给亲友，房间密码另发。打开链接后需先登录或注册，再按提示加入房间。注册邀请码与房间密码分开使用。至少两人入座后，房主点「开始发牌」。

</details>

<details>
<summary><b>怎么进管理后台、邀请用户或设置机器人？</b></summary>

在游戏文件夹里另开一个命令窗口。选对应的一行查看初始密码。**先保存好密码，再登录。首次登录成功后密码文件会自动删除。**

| 启动方式 | 查看初始密码 |
| --- | --- |
| A · Windows | `Get-Content .\native-data\accounts\admin-password` |
| A · Mac / Linux | `cat native-data/accounts/admin-password` |
| B · Windows / Mac | `docker compose exec -T rooms cat /app/data/admin-password` |
| B · Ubuntu | `sudo docker compose exec -T rooms cat /app/data/admin-password` |

在运行游戏的电脑上打开 [管理后台](http://127.0.0.1:8080/admin/)。点「模型设置」，填入模型服务商提供的地址、模型名和 API 密钥，保存后回到游戏。教学和真人局无需配置。

默认支持 DeepSeek 和 OpenAI，地址可填 `https://api.deepseek.com` 或 `https://api.openai.com`。其他兼容服务需在启动前用 `MODEL_ALLOWED_HOSTS` 指定可信的公网 HTTPS 域名，多个域名用英文逗号分隔。更换地址请重新填写密钥。

每个机器人行动时，服务器都会把它自己的牌和公开桌面信息发给模型，可能按次或按用量收费。快速结算也会调用模型。请求失败、超过 8 秒或动作无效时，机器人会优先过牌，不能过牌就弃牌，牌桌会显示提示。

</details>

## 4. 下次怎么玩？

先结束牌局，停止游戏会关闭房间。在原来的游戏文件夹里重新打开命令窗口。**想继续邀请亲友，请用上面的家庭网络命令启动。**

| 方式 | 停止游戏 | 下次启动 |
| --- | --- | --- |
| A · Windows | Ctrl+C | `npm.cmd start` |
| A · Mac / Linux | Ctrl+C | `npm start` |
| B · Windows / Mac | `docker compose stop` | `docker compose up -d --wait` |
| B · Ubuntu | `sudo docker compose stop` | `sudo docker compose up -d --wait` |

<details>
<summary><b>打不开游戏怎么办？</b></summary>

- 找不到 `package.json` 或 `compose.yaml`？回到第 1 步，打开能看到这两个文件的文件夹，再从那里打开命令窗口。
- 找不到 `npm` 或 `docker`？安装完成后关闭并重新打开命令窗口。使用 Docker 时，确认 Docker 已启动。
- 提示 `8080` 被占用？先试着打开游戏，可能已经启动。不要同时启动 A 和 B。
- 手机打不开？别把 `127.0.0.1` 发给朋友。检查手机是否连了访客 Wi-Fi，电脑地址是否变化，防火墙是否允许家庭网络访问游戏。

</details>

<details>
<summary><b>怎么备份或换新版？</b></summary>

先停游戏。用 A 就把游戏文件夹里的 `native-data` 整个复制到安全位置。用 B 请按 [Docker 备份与恢复步骤](https://github.com/bulingfeng/texas-porker/blob/45d9480e24eaa26118169e90295a9b5171c4de3f/README.zh-CN.md#备份与恢复)操作。课程进度和牌局记录存在浏览器里，清除网站数据会丢失这些记录。

更新时，把新版 ZIP 解压到临时文件夹。将里面的文件复制到原游戏文件夹，替换同名文件，保留原来的 `native-data` 和 `.env`（如果有）。按第 2 步原来的方式重新运行安装和启动命令，确认原账号能登录。

</details>
