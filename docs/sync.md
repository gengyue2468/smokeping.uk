# smokeping-sync

将 SmokePing 配置与 RRD 打包为不可变快照，校验通过后原子发布为新的一代（`current -> generations/<32 hex>`），并生成 `data/sync-manifest.json`。

```sh
make build-go   # 生成 bin/smokeping-sync
```

## SSH 拉取（`pull`）

需要把同一二进制放到源主机作为 helper，并自行配置好 SSH 认证。

```sh
./bin/smokeping-sync pull \
  --host example \
  --remote-helper /abs/path/smokeping-sync \
  --config-dir /path/to/config \
  --data-dir /path/to/rrds \
  --destination /path/to/output \
  --validator /abs/path/smokeping-reader \
  --attempts 3 --timeout 300 --validation-timeout 300 \
  --accept-writer-lock-conflicts
```

- 源端只读五份公开配置与白名单 RRD，未变化的 RRD 通过哈希比对在代之间硬链接复用。
- 读取活跃 RRD 时会对单文件加共享锁，可能与正在写入的 RRDtool 产生短暂冲突（因此需要显式传 `--accept-writer-lock-conflicts`）。

## 导入已有快照（`import`）

如果外部已经准备好了包含 `config/` 和 `data/` 的不可变快照目录，可以直接导入：

```sh
./bin/smokeping-sync import \
  --source /path/to/snapshot \
  --destination /path/to/output \
  --validator /abs/path/smokeping-reader \
  --source-is-immutable
```

## 发布与清理

- 发布前会调用 `smokeping-reader -validate-snapshot` 校验 staging 目录，通过后原子切换 `current`；失败时保持旧代不变。
- 工具默认保留旧代，不自动 GC。如需手动清理旧代，按顺序获取 `<root>/.lock` 和 `<root>/.reader-readers.lock` 的排他锁后，只删除非 `current` 指向的目录即可。
