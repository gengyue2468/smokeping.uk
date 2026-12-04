# smokeping-reader

基于 `librrd`（CGO）的只读 SmokePing RRD 服务，提供 `GET /v1/{targets,summary,history,sync}`。

直接解析 `Database`、`General`、`Slaves`、`Targets`、`Presentation` 五份配置（不执行 Perl、不展开 `include`、不支持 `multihost`）。

## 用法

构建需要 Go 1.24+、C 编译器、`pkg-config` 和 `librrd`（`CGO_ENABLED=1`）。

```sh
./bin/smokeping-reader -config /path/to/config -data /path/to/data -listen 127.0.0.1:9109
```

参数：

- `-listen`：监听地址（默认 `127.0.0.1:9109`）
- `-config` / `-data`：静态配置与 RRD 目录
- `-root`（或环境变量 `SMOKEPING_ROOT`）：读取 `smokeping-sync` 发布的分代目录（启用后忽略 `-config`/`-data`）
- `-sync-manifest`：指定 `sync-manifest.json` 路径（默认 `<data>/sync-manifest.json`）
- `-validate-snapshot <dir>`：离线校验配置和 RRD 后退出

## 说明

- `-root` 模式下，每次请求先获取 `<root>/.reader-readers.lock` 共享锁再解析 `current`，保证单次请求全程读同一代。
- 配置与响应默认缓存 30 秒，`librrd` 调用在进程内串行执行。
- 服务不带鉴权，默认仅监听回环地址，请勿直接暴露到公网。
