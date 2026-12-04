# 部署说明

架构分为两台主机角色：

- **Web 主机**：托管静态前端、`smokeping-api`、`smokeping-reader`、`smokeping-sync` 定时拉取与旧代清理。
- **SmokePing 主机**：只运行 SmokePing 采样与静态二进制 `smokeping-sync`（供 SSH 拉取调用），不跑查询服务。

## 1. GitHub Actions 配置

在仓库的 `Settings → Secrets and variables → Actions` 中配置：

**Secrets**
- `WEB_HOST` / `WEB_USER` / `WEB_SSH_KEY`：Web 主机 SSH 连接信息
- `SMOKEPING_HOST` / `SMOKEPING_USER` / `SMOKEPING_SSH_KEY`：SmokePing 主机 SSH 连接信息

**Variables**
- `WEB_FRONTEND_DIR`（必填）：Web 主机静态前端目录
- `WEB_SSH_PORT` / `SMOKEPING_SSH_PORT`（可选，默认 `22`）
- `VITE_SYNC_FRESHNESS_SECONDS`（可选，例如 `900`）

## 2. Web 主机一次性初始化

1. 安装 `librrd` 运行库（Debian 13：`sudo apt-get install -y librrd8t64`，或 `librrd-dev`）。
2. 创建运行用户与镜像目录：
   ```sh
   sudo useradd --system --create-home --shell /usr/sbin/nologin smokeping
   sudo install -d -o smokeping -g smokeping -m 0700 /var/lib/smokeping-mirror
   ```
3. 为 `smokeping` 用户配置 `~smokeping/.ssh/config` 与专用密钥，能免密 `ssh smokeping-source` 到 SmokePing 主机（建议在 SmokePing 主机 `authorized_keys` 中用 `command=` 限制只允许执行 `smokeping-sync source ...`）。
4. 安装 unit、脚本与环境文件：
   ```sh
   sudo install -m 0755 deploy/scripts/smokeping-gc.sh /usr/local/libexec/smokeping/smokeping-gc.sh
   sudo install -m 0644 deploy/systemd/smokeping-{reader,api,sync}.service /etc/systemd/system/
   sudo install -m 0644 deploy/systemd/smokeping-sync.timer /etc/systemd/system/
   sudo install -m 0640 -o root -g smokeping deploy/systemd/smokeping-sync.env.example /etc/smokeping-sync.env
   # 按实际路径编辑 /etc/smokeping-sync.env 后执行首次同步并启动服务：
   sudo systemctl daemon-reload
   sudo systemctl start smokeping-sync.service
   sudo systemctl enable --now smokeping-reader.service smokeping-api.service smokeping-sync.timer
   ```
5. 反向代理（以 Caddy 为例）：把 `/api/smokeping/*` 直接反代到 `127.0.0.1:9108`（**不要** strip `/api`），其余路径指向 `WEB_FRONTEND_DIR`。

## 3. SmokePing 主机一次性初始化

1. 触发一次部署（或手动复制 `bin/smokeping-sync` 到 `/usr/local/libexec/smokeping/smokeping-sync`）。
2. 确保拉取用的 SSH 账号对 SmokePing 的 `config/`（五份公开配置）与 `data/`（RRD）有只读权限。
3. 切换验证通过后，即可停用旧的 exporter 服务与对应反代路由。
