# smokeping-api

无 CGO 的公网只读 API 服务，只暴露 4 个 `GET` 路由并固定映射到 reader 的 `/v1/*`：

- `GET /api/smokeping/targets`
- `GET /api/smokeping/summary`
- `GET /api/smokeping/history`
- `GET /api/smokeping/sync`

## 行为

- 不读本地 RRD 或配置文件，只做白名单路由与参数转发。
- `history` 只接受已知查询参数，并在转发前对 `sources` 排序以规范化缓存键。
- 不转发客户端 Cookie 等任意请求头，不跟随上游重定向。
- 所有响应均带 `Cache-Control: no-store`；上游不可用或 5xx 时统一返回 `502`（不泄露内部错误）。

## 运行

```sh
make build-go
./bin/smokeping-api -listen 127.0.0.1:9108 -upstream http://127.0.0.1:9109
```

- `-listen`：监听地址，默认 `127.0.0.1:9108`
- `-upstream`：reader 地址，默认 `http://127.0.0.1:9109`（支持 HTTP/HTTPS，跨机请用 HTTPS 或私网）
