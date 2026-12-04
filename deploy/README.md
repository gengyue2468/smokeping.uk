# 部署模板

通用的 systemd 配置、清理脚本与 GitHub Actions 部署说明。

## 文件说明

- `systemd/smokeping-reader.service`：以 `-root` 模式运行 `smokeping-reader`（默认监听 `127.0.0.1:9109`）
- `systemd/smokeping-api.service`：运行 `smokeping-api`（默认监听 `127.0.0.1:9108`，转发到 `smokeping-reader`）
- `systemd/smokeping-sync.service` & `smokeping-sync.timer`：定时拉取快照并触发旧代清理
- `systemd/smokeping-sync.env.example`：同步环境变量模板（复制到 `/etc/smokeping-sync.env`）
- `scripts/smokeping-gc.sh`：按 `.lock` → `.reader-readers.lock` 锁协议清理旧代

## 启用步骤

1. 在运行 `smokeping-reader` 的主机安装 `librrd` 运行库，创建 `smokeping` 用户与镜像目录。
2. 将 `scripts/smokeping-gc.sh` 放到 `/usr/local/libexec/smokeping/`，将 unit 文件放到 `/etc/systemd/system/`，按需编辑 `/etc/smokeping-sync.env`。
3. 先手动执行一次 `systemctl start smokeping-sync.service` 完成首次同步，再启用 `smokeping-reader.service`、`smokeping-api.service` 和 `smokeping-sync.timer`。
4. 反向代理将 `/api/smokeping/*` 转发到 `127.0.0.1:9108`（不要去掉 `/api` 前缀），其余路径指向静态前端构建目录。

## GitHub Actions

在 `Settings → Secrets and variables → Actions` 配置：

- **Secrets**：`WEB_HOST`、`WEB_USER`、`WEB_SSH_KEY`、`SMOKEPING_HOST`、`SMOKEPING_USER`、`SMOKEPING_SSH_KEY`
- **Variables**：`WEB_FRONTEND_DIR`（必填）、`WEB_SSH_PORT` / `SMOKEPING_SSH_PORT`（可选，默认 `22`）、`VITE_SYNC_FRESHNESS_SECONDS`（可选）
