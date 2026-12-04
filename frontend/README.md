# smokeping.uk

简洁、轻量高效的 smokeping 前端，后端是基于 smokeping 的神秘 middleware

因为 smokeping 原版实在是太古老难用以及 chart 的渲染竟然也需要交给服务端，小鸡鸡 CPU 要爆炸了，与其折腾小鸡不如把压力转嫁给客户端，所以写个现代化一点的前端。

## 环境变量

- `SMOKEPING_API_PROXY_TARGET`：开发/预览时 `/api` 的代理地址，默认 `http://127.0.0.1:9108`。
- `VITE_API_BASE_URL`：构建时指定 API 基地址；不设则直接请求同源 `/api`（生产部署把 `/api` 反代到 `smokeping-api` 即可）。
- `VITE_SYNC_FRESHNESS_SECONDS`：可选，同步状态过期阈值（正整数秒），超过该时间页面顶部会提示同步已过期。
