# smokeping-reader

运行在数据源主机的私有只读服务，通过 `librrd`（CGO）直接读取 RRD，提供 `GET /v1/{targets,summary,history,sync}`。

只读取 SmokePing 的 `Database`、`General`、`Slaves`、`Targets`、`Presentation` 五份配置，不执行 Perl、不展开 `include`、不支持 `multihost`。

## 构建与运行

需要 Go 1.24+、C 编译器、`pkg-config` 和 `librrd` 开发库（`CGO_ENABLED=1`）。

```sh
make build-go
./bin/smokeping-reader -config /config -data /data -listen 127.0.0.1:9109
```

常用参数：

- `-listen`：监听地址，默认 `127.0.0.1:9109`
- `-config` / `-data`：直接指定配置和 RRD 目录
- `-root`（或环境变量 `SMOKEPING_ROOT`）：读取 `smokeping-sync` 发布的分代目录（启用后忽略 `-config`/`-data`）
- `-sync-manifest`：指定 `sync-manifest.json` 路径（默认 `<data>/sync-manifest.json`，内容为 `{"version":1,"completedAt":<Unix秒>}`）
- `-validate-snapshot <dir>`：不启动服务，校验指定目录的配置和 RRD 后输出结果并退出

## 分代与限制

- `-root` 模式下，每次请求先对 `<root>/.reader-readers.lock` 加共享锁再解析 `current` 软链，保证单个请求全程读同一代；切换代时自动清空内存缓存。
- 配置与响应默认缓存 30 秒（响应缓存上限 64 条 / 16 MiB，单响应 4 MiB），`librrd` 调用在进程内串行执行。
- 服务无鉴权，默认仅监听回环地址；跨主机访问务必限制在内网或 Tailnet，不要公网裸奔。
