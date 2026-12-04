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
- 未变化的 RRD 通过哈希比对在代之间硬链接复用。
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
