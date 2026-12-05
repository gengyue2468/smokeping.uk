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
