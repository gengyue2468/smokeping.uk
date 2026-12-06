# 本机 SSH 快照流 benchmark

`benchmarks/ssh_transfer.py` 在临时目录构造公开配置、生成真实 RRD、编译基线提交 `90dc0ec5` 和当前工作区代码，启动监听 `127.0.0.1` 的临时 sshd，然后运行受限 `source` 命令。结束后删除临时目录并关闭 sshd。需要 Go、Python 3、OpenSSH 客户端和服务端、ssh-keygen、tar、git 和 rrdtool。sshd 必须能在本机以当前用户进行公钥认证。

```sh
python3 benchmarks/ssh_transfer.py --rrdtool rrdtool --go go --files 4 --rows 8192 --repeats 3 > /tmp/smokeping-ssh-results.jsonl
```

每个文件有一个 GAUGE 数据源和 8192 行 AVERAGE RRA，写入周期性数值。四种场景依次为首次无基底、与基底完全一致、每个 RRD 更新一行、每个 RRD 更新 8192 行完成一次环形轮换。每个变体都使用相同基底。`old_plain` 和 `old_ssh` 使用旧版 source，分别关闭和开启 SSH 压缩。`gzip` 使用新 source 的 gzip，不请求差量。`delta_gzip` 使用新 source 的 gzip 和块签名。每轮重新建立 SSH 连接。

JSONL 中 `baseline_bytes` 是输入 JSON 的长度，`application_bytes` 是 source 输出的长度。`ssh_sent_bytes` 和 `ssh_received_bytes` 来自 SSH 客户端的 `Transferred` 行，包含 SSH 握手与协议字节，分别为客户端发送和接收，不包含 TCP/IP 包头。`source_cpu_seconds` 和 `source_peak_rss_kib` 来自 source 子进程的 `wait4`，`ssh_client_cpu_seconds` 和 `ssh_client_peak_rss_kib` 来自 SSH 客户端子进程。耗时包括 SSH 连接。输出在测量驱动中缓冲，这项实验只测 source 流，未执行镜像端重建或 validator，不能报告镜像端 CPU、RSS、实际磁盘写入量或差量命中率。文件大小不是磁盘写入量。不同主机、数据分布、缓存和 SSH 算法会改变结果。

## 实测

2026-12-06 在隔离环境中使用 Go 1.24.13、RRDtool 1.7.2 和 OpenSSH 10.0p2，4 个 RRD 共 264,480 字节，每种情况重复 3 次。命令中的 rrdtool 路径指向临时解压的 Debian 包，动态库由 `LD_LIBRARY_PATH` 指定。下表为中位数。基线、应用、SSH 上行及下行单位均为字节，CPU 单位为秒，RSS 单位为 KiB。镜像列仅代表 SSH 客户端进程。

| 场景 | 模式 | 基线 | 应用 | SSH 上行 | SSH 下行 | 源 CPU | 源 RSS | SSH 客户端 CPU | SSH 客户端 RSS |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 首次 | old_plain | 2 | 274432 | 3824 | 278180 | 0.0061 | 4336 | 0.0195 | 5760 |
| 首次 | old_ssh | 2 | 274432 | 3704 | 6312 | 0.0059 | 4336 | 0.0178 | 5888 |
| 首次 | gzip | 32 | 2605 | 3816 | 6156 | 0.0080 | 5300 | 0.0164 | 5504 |
| 首次 | delta_gzip | 32 | 2605 | 3816 | 6136 | 0.0085 | 5300 | 0.0166 | 5504 |
| 不变 | old_plain | 349 | 10240 | 4136 | 13808 | 0.0055 | 4336 | 0.0163 | 5504 |
| 不变 | old_ssh | 349 | 10240 | 3872 | 4016 | 0.0045 | 4336 | 0.0184 | 5760 |
| 不变 | gzip | 379 | 570 | 4168 | 4096 | 0.0071 | 5060 | 0.0178 | 5504 |
| 不变 | delta_gzip | 903 | 570 | 4688 | 4096 | 0.0065 | 5060 | 0.0169 | 5504 |
| 单行更新 | old_plain | 349 | 274432 | 4176 | 278196 | 0.0047 | 4336 | 0.0170 | 5760 |
| 单行更新 | old_ssh | 349 | 274432 | 3912 | 6296 | 0.0057 | 4336 | 0.0169 | 6016 |
| 单行更新 | gzip | 379 | 2592 | 4168 | 6140 | 0.0068 | 5172 | 0.0166 | 5504 |
| 单行更新 | delta_gzip | 903 | 3038 | 4688 | 6604 | 0.0086 | 5444 | 0.0169 | 5504 |
| 环形轮换 | old_plain | 349 | 274432 | 4176 | 278200 | 0.0069 | 4336 | 0.0179 | 5760 |
| 环形轮换 | old_ssh | 349 | 274432 | 3912 | 6344 | 0.0050 | 4336 | 0.0185 | 5888 |
| 环形轮换 | gzip | 379 | 2600 | 4168 | 6148 | 0.0086 | 5172 | 0.0161 | 5504 |
| 环形轮换 | delta_gzip | 903 | 2600 | 4688 | 6148 | 0.0078 | 5572 | 0.0164 | 5504 |

这些 RRD 很小、周期数据高度可压缩。单行更新时差量加 gzip 的应用输出比整文件 gzip 大，签名还增加上行字节。结果不代表生产数据或 Netcup 带宽。

压缩截断和 CRC 错误的回滚通过 `TestTransferCompatibilityAndFailure` 直接调用 pull 测试，确认 `current` 保持指向旧代。前端浏览器测试 `frontend/tests/polling.cjs` 打开实际目标页面并模拟 API 响应，覆盖同代刷新、代际变化和来源切换。需要本机 Playwright、Chromium，以及监听 `127.0.0.1:43811` 的 Vite 开发服务器。

## 真实 pull 与大 RRD 稳态测量

`benchmarks/pull_benchmark.py` 建立相同的隔离 SSH 环境，先为每个模式创建独立基底。每次测量都复制该基底、对每个源 RRD 更新一行，再通过实际 `pull`、reader validator 和原子发布入口同步，最后逐字节对比发布文件。三个重复使用各自复制的相同基底。`gzip` 模式通过 `--no-delta` 禁用块签名，保留 gzip 和整文件复用。此前小样本的结果保留在上表。

```sh
python3 benchmarks/pull_benchmark.py --rrdtool rrdtool --go go --files 2 --rows 131072 --repeats 3 > /tmp/smokeping-pull-results.jsonl
```

同日环境中，两个完整 RRD 共 2,098,320 字节，每文件约 1 MiB，含 131,072 条周期性历史数据。数值仍高度可压缩。下表为三次中位数。`pull` CPU 和 RSS 是 pull 进程本身，不包括 SSH、源 helper 和 validator。写入量来自以 1 ms 周期读取 `/proc/<pull-pid>/io` 的 `write_bytes` 最大值，采样可能漏掉进程结束前的最后写入，属于下界；内核计数、页缓存、文件系统与存储层的写入行为可能不同，也可能包含已等待子进程的统计，不能当成设备总写入。原版没有应用统计字段。SSH 字节来自客户端，含握手。

| 模式 | 基线 B | 应用 B | SSH 上行 B | SSH 下行 B | pull CPU 秒 | pull RSS KiB | 采样写入 B | 差量命中率 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| old_plain | 未测 | 未测 | 4040 | 2111196 | 0.1000 | 10688 | 2150400 | 未提供 |
| old_ssh | 未测 | 未测 | 3864 | 16856 | 0.1258 | 10696 | 2166784 | 未提供 |
| gzip | 205 | 11130 | 3952 | 15076 | 0.0691 | 10636 | 2166784 | 0 |
| delta_gzip | 1747 | 1816 | 5496 | 5304 | 0.0788 | 10892 | 2162688 | 0.937535 |

该样本中差量缩小应用流和 SSH 下行，增加基线上行和 pull CPU。完整 staging 文件仍需写入，因此采样写入量相近。`--no-delta` 是供操作者按数据分布选择的开关，默认仍使用差量；现有策略在原始差量不小于原文件时回退整文件，但不会预测 gzip 后的大小。小文件和压缩性强的数据可能使差量开销超过节省。

该 pull 脚本还用独立目的目录执行旧 pull 与新 source、新 pull 与旧 source 的双向版本错配，分别完成首轮和更新后的同步，并逐字节检查发布文件。2026-12-06 使用 1 个 8192 行 RRD 的运行中，两种组合均通过。
