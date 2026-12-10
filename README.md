# smokeping.uk

SmokePing 的现代化静态前端与配套 Go 后端。图表渲染全部交给浏览器，服务端只做轻量的只读数据读取与转发。

```text
browser → smokeping-api → smokeping-reader → SmokePing RRD
```

- `frontend/`：Svelte 静态前端，默认调用同源 `/api/smokeping/*`，生产构建可配置独立 API 域名
- `cmd/smokeping-api`：面向公网的只读 API 转发层（无 CGO）
- `cmd/smokeping-reader`：数据源主机的私有 RRD 读取服务（依赖 `librrd`）
- `cmd/smokeping-sync`：可选的快照拉取与分代发布工具
- `docs/`：各服务说明（[api](docs/api.md) / [reader](docs/reader.md) / [sync](docs/sync.md)）

## 构建与开发

环境要求：Go 1.24+（构建 `reader` 需 C 编译器、`pkg-config`、`librrd`），前端需 Node 24+ 和 pnpm。

```sh
make install   # 安装前端依赖
make dev       # 启动前端开发服务器（默认代理 /api 到 127.0.0.1:9108）
make build     # 构建前端静态产物与 bin/ 下的 Go 二进制
make test      # 前端测试 + Go race 测试
make check     # prettier、svelte-check、gofmt、go vet
make ci        # check + test + build
```

常用变量：`BIN`（默认 `bin`）、`CGO`（默认 `1`）、`PNPM`（默认 `pnpm`）。

开发环境始终使用 Vite 的 `/api` 代理。生产构建可设置
`VITE_API_BASE_URL=https://api.smokeping.uk`，使浏览器请求
`https://api.smokeping.uk/smokeping/*`；留空仍使用同源 `/api/smokeping/*`。
独立域名需配置反向代理和后端 CORS 白名单，详见 [部署说明](deploy/README.md)。

## 部署注意

`smokeping-api` 和 `smokeping-reader` 默认都只监听回环地址。`reader` 不带鉴权，**不要直接暴露到公网**，跨机调用请走 HTTPS 或 Tailnet/内网。
