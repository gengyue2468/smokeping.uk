# smokeping-sync

快照同步与原子分代发布工具（`current -> generations/<32 hex>`），发布时自动生成 `data/sync-manifest.json`。

## SSH 拉取（`pull`）

在数据源主机放置同一份 `smokeping-sync` 二进制作为 helper：

```sh
./bin/smokeping-sync pull \
  --host <ssh-host> \
  --remote-helper /path/to/smokeping-sync \
  --config-dir /path/to/config \
  --data-dir /path/to/rrds \
  --destination /path/to/mirror \
  --validator /path/to/smokeping-reader \
  --attempts 3 --timeout 300 --validation-timeout 300 \
  --accept-writer-lock-conflicts
```

- 仅传输五份公开配置和 `.rrd` 文件（自动跳过 `*.slave_cache` 与 `__sortercache/` 运行时缓存）。
- 源端按官方 `Config::Grammar` 语义展开配置（注释、续行、`@include`、`@define`），再只保留 reader 需要的公开变量；密码、secrets、`++ override` 变量与 `InfluxDB` 凭据不会离开源主机。
- 未变化的 RRD 通过哈希比对在代之间硬链接复用；每代根目录写入 `checksums.json`（SHA-256/大小/mtime）与 `reused.json`，下一代优先复用这些元数据，避免重复扫描和重复哈希旧文件。
- 采集时不再生成临时 spool 文件：先计算哈希，内容变化才第二次读取源文件直接写入 tar；1 MiB 复用缓冲区减少系统调用。
- 读取源端 RRD 时会加单文件共享锁（需显式传 `--accept-writer-lock-conflicts`）。

## 本地导入（`import`）

导入已准备好的不可变快照目录（包含 `config/` 与 `data/`）：

```sh
./bin/smokeping-sync import \
  --source /path/to/snapshot \
  --destination /path/to/mirror \
  --validator /path/to/smokeping-reader \
  --source-is-immutable
```

## 发布与清理

- 切换 `current` 前会调用 `smokeping-reader -validate-snapshot` 校验 staging 目录，校验失败时保持旧代不变。
- 默认保留旧代；清理时需依次获取 `<root>/.lock` 与 `<root>/.reader-readers.lock` 排他锁后只删除非 `current` 目录（参考 `deploy/scripts/smokeping-gc.sh`）。

## 增量传输与统计

新版本 pull 会在基线中协商 gzip 数据流与固定 64 KiB 块差量。旧 source 忽略协商字段并返回原始 tar，旧 pull 不发送协商字段。签名预算为 4 MiB，签名不可用、文件大小变化或差量不小于整文件时传整文件。压缩和差量均以流方式处理。接收端校验 gzip 尾部、基底 SHA-256 和重建文件 SHA-256 后才运行 validator。失败时丢弃 staging，原代保持不变。

每次采集尝试在标准错误输出 `snapshot transfer` 记录。`baseline_bytes` 是写入 SSH 子进程标准输入的基线字节，`application_bytes` 是从其标准输出读取的应用数据流字节，`tar_bytes` 是解压后的 tar 字节，`compression_ratio` 是前者除以后者。`rrd_bytes` 是本次已接收文件的逻辑大小，`reused_bytes` 是整文件复用字节，`delta_reused_bytes` 是块差量中从基底复制的字节，`delta_hit_ratio` 是块差量复用字节除以所有已接收 RRD 逻辑字节。文件计数分为全量、整文件复用和差量。失败时统计代表失败前已处理的部分，`capture_success` 只代表采集结果，发布仍需验证。应用层计数不包含 SSH 握手、协议、加密及网络开销，不能作为线上字节数。

如果本地测量显示块签名与差量导致净开销，可给 `pull` 加 `--no-delta`，保留 gzip 和整文件复用。可复现实验与限制见 [SSH benchmark](ssh-benchmark.md)。
