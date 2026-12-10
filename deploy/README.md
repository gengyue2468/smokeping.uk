# 部署模板

通用的 systemd 配置、清理脚本与 GitHub Actions 部署说明。

## 文件说明

- `systemd/smokeping-reader.service`：以 `-root` 模式运行 `smokeping-reader`（默认监听 `127.0.0.1:9109`）
- `systemd/smokeping-api.service`：运行 `smokeping-api`（默认监听 `127.0.0.1:9108`，转发到 `smokeping-reader`）
- `systemd/smokeping-api.env.example`：API 的可选 CORS 环境变量模板
- `systemd/smokeping-sync.service` & `smokeping-sync.timer`：定时拉取快照并触发旧代清理
- `systemd/smokeping-sync.env.example`：同步环境变量模板（复制到 `/etc/smokeping-sync.env`）
- `scripts/smokeping-gc.sh`：按 `.lock` → `.reader-readers.lock` 锁协议清理旧代

## 启用步骤

1. 在运行 `smokeping-reader` 的主机安装 `librrd` 运行库，创建 `smokeping` 用户与镜像目录。
2. 将 `scripts/smokeping-gc.sh` 放到 `/usr/local/libexec/smokeping/`，将 unit 文件放到 `/etc/systemd/system/`，按需编辑 `/etc/smokeping-sync.env`。
3. 先手动执行一次 `systemctl start smokeping-sync.service` 完成首次同步，再启用 `smokeping-reader.service`、`smokeping-api.service` 和 `smokeping-sync.timer`。
4. 反向代理将 `/api/smokeping/*` 转发到 `127.0.0.1:9108`（不要去掉 `/api` 前缀），其余路径指向静态前端构建目录。

### 独立 API 域名

例如前端是 `https://smokeping.uk`，API 是 `https://api.smokeping.uk`：

1. 构建前端时设置 `VITE_API_BASE_URL=https://api.smokeping.uk`。浏览器将请求 `/smokeping/*`。留空时保持同源 `/api/smokeping/*`；若公网 API 仍保留 `/api` 前缀，可设为 `https://api.smokeping.uk/api`。
2. 反向代理将公网 `/smokeping/*` 转发到 `127.0.0.1:9108/api/smokeping/*`，保持路径和查询参数正确。仅公开 `smokeping-api`，不要公开 `smokeping-reader`。
3. 将模板复制为 `/etc/smokeping-api.env`，设置 `SMOKEPING_CORS_ORIGINS=https://smokeping.uk`，安装或更新本项目的 API systemd unit 后执行 `systemctl daemon-reload` 并重启 `smokeping-api`。已有的 unit 不会因更新二进制自动加入 `EnvironmentFile`，可用 systemd override 配置。也可使用启动参数 `-cors-origins`。多个来源用逗号分隔，必须包含协议和必要端口，不带路径或末尾斜杠；默认不启用 CORS。
4. 前端变量在构建时写入静态文件，修改后需重新构建；本地开发始终走 `/api`。HTTPS 前端应使用 HTTPS API。CORS 不是鉴权，代理自行生成的错误响应如需浏览器读取，也需在代理层设置 CORS。

## GitHub Actions

在 `Settings → Secrets and variables → Actions` 配置：

- **Secrets**：`WEB_HOST`、`WEB_USER`、`WEB_SSH_KEY`、`SMOKEPING_HOST`、`SMOKEPING_USER`、`SMOKEPING_SSH_KEY`
- **Variables**：`WEB_FRONTEND_DIR`（必填）、`WEB_SSH_PORT` / `SMOKEPING_SSH_PORT`（可选，默认 `22`）、`VITE_SYNC_FRESHNESS_SECONDS`（可选）、`VITE_API_BASE_URL`（可选，构建时的 API 基础地址）
