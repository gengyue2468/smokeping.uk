# smokeping-reader

基于 `librrd`（CGO）的只读 SmokePing RRD 服务，提供 `GET /v1/{targets,summary,history,sync}`。

直接解析 `Database`、`General`、`Slaves`、`Targets`、`Presentation` 五份配置（不执行 Perl）。配置词法与官方 `Config::Grammar` 保持一致：`#` 注释、行尾 `\` 续行、`@include`、`@define`、`*** Section ***`、`+`/`++` 分层、引号/转义表格字段。

## 配置兼容性

- `@include` 相对当前配置文件目录解析，也接受容器内的 `/config/...`；包含路径被限制在配置根目录内，并限制嵌套深度、文件数与总大小。
- `@define` 对后续行做字面替换；不会把定义内容当作正则。
- `Database` 支持 `AVERAGE`/`MIN`/`MAX` 归档表与可选的 `+ InfluxDB` 子节（凭据不会被公开）。
- `Slaves` 名称允许 `.`，并接受 `++ override` 子节（仅用于兼容，不进入公开模型）。
- `Targets` 支持继承（`probe`/`slaves`/`nomasterpoll`/`pings`/`step` 等）以及每个目标自己的 `step`/`pings`。
- `Presentation` 支持 `\d+[smhdwy]` 范围（`y` = 365 天）、`detail` 表格、`loss_colors`/`uptime_colors` 与 `charts` 排序器；`multihost`、`hierarchies` 会被接受但忽略。
- 同一 section 内重复变量会报错；覆盖从父 section 继承的值则允许。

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
- 配置与响应默认缓存 30 秒，`librrd` 调用在进程内串行执行；HTTP 处理并发数受限。
- history 会按目标自身的 `step` 选择归档分辨率，并对多 source 的返回单元数设置全局预算，避免内存放大。
- 发布代中的 `checksums.json` 记录每个 RRD 的 SHA-256、大小与 mtime；`reused.json` 列出从上一代硬链接复用、已校验过的 RRD。`-validate-snapshot` 只对真正新增的 RRD 调用 `librrd`，复用文件仅核对代内元数据。
- 服务不带鉴权，默认仅监听回环地址，请勿直接暴露到公网。

### 并发和取消

Reader 对 History 和 Summary 使用有限工作槽，满载时返回 503；Sync 和缓存命中不等待已开始的 History 运算。不可变分代的查询在持有读者共享锁的同时复制配置与路径视图，代际切换后旧结果不能写入新代缓存。相同代、相同参数和相同时间步的并发 History 合并为一次计算；单个请求取消不影响其他等待者，最后一个等待者离开后会取消可取消的 Go 工作。已进入的 librrd C 调用不能被中断，其工作槽和分代保护保持到调用返回。直接读取模式仍按既有周期重新解析配置。

Gateway 对 History 和 Summary 限制并发并在满载时返回 503，Sync 使用独立通路。相对时间的 History 缓存不会跨越采样步边界。统计值仍基于返回的降采样结果，响应结构保持不变。

Summary 的缓存最多保留 30 秒，且不会越过已有样本变为 stale 的时间；相对 History 也不会越过目标采样步边界。浏览器按 Summary 的生成时间、stale 时刻和目标采样步设置同代数据有效期，期内只检查 Sync，到期后重新获取数据。浏览器的 History 请求共享三个并发槽；503 根据 Retry-After 有限重试，等待不会占用槽，排队和等待均可取消。直接读取模式或 Sync 不可用时仍请求 Targets 和 Summary。

当前刷新事务尚不能预载变更后的图表拓扑。若已加载的配置或排名条目集合发生变化，页面暂时保留旧视图并将刷新标记为失败；重新加载页面可读取新配置。该限制需要由候选视图预加载替代后才能解除。
