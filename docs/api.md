# smokeping-api

无 CGO 的只读 HTTP 转发服务，暴露 4 个 `GET` 路由并映射到 `smokeping-reader` 的 `/v1/*`：

- `GET /api/smokeping/targets`
- `GET /api/smokeping/summary`
- `GET /api/smokeping/history`
- `GET /api/smokeping/sync`

## 行为

- 仅允许白名单路由、`GET` 方法和已知的 `history` 查询参数（`sources` 转发前自动排序）。
- 不转发客户端任意请求头，不跟随上游重定向，所有响应均返回 `Cache-Control: no-store`。
- 上游异常或 5xx 统一返回不泄露内部细节的 `502`。

## 用法

```sh
./bin/smokeping-api -listen 127.0.0.1:9108 -upstream http://127.0.0.1:9109
```

- `-listen`：监听地址（默认 `127.0.0.1:9108`）
- `-upstream`：reader 基地址（默认 `http://127.0.0.1:9109`，支持 HTTP/HTTPS）
