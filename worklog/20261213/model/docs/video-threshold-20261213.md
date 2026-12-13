# 视频阈值重写与线上验证（2026-12-13）

## 阈值

新模型 `patch-temporal-v2` 的分数方向：

```text
Patch-weighted D3 window minimum
lower is more suspicious
```

采用保守三段阈值：

```text
score <= 1.0       → forged
1.0 < score < 4.0  → suspicious
score >= 4.0       → authentic
```

环境变量：

```env
VIDEO_FAKE_THRESHOLD=1.0
VIDEO_REAL_THRESHOLD=4.0
VIDEO_SCORE_SCALE=1
```

## 依据

已有 7 条带标签视频的分数：

| 样本 | 标签 | raw score |
|---|---|---:|
| `easy/fake1` | fake | 3.9037 |
| `easy/fake2` | fake | 0.6037 |
| `easy/half` | half | 1.9200 |
| `easy/real1` 截 10s | real | 2.1778 |
| `hard/fake1` | fake | 0.8441 |
| `hard/real1` | real | 0.7466 |
| `hard/real2` | real | 4.5345 |

没有单阈值能完全分开：

- `hard/real1` 0.7466 与 `hard/fake1` 0.8441 重叠
- `easy/fake1` 3.9037 高于 `easy/real1` 2.1778

因此不用单阈值，采用“低分只报 forged、高分才报 authentic、中间一律 suspicious”的保守映射。

## 线上 BFF 验证

| 样本 | 报告 | 判定 | 伪造概率 | raw |
|---|---|---|---:|---:|
| `hard/fake1` | `JW-20261213-D2B5` | forged | 90% | 0.8441 |
| `easy/fake1` | `JW-20261213-512C` | suspicious | 50% | 3.9037 |
| `hard/real2` | `JW-20261213-A092` | authentic | 10% | 4.5345 |
| `hard/real1` | `JW-20261213-02A4` | forged | 90% | 0.7466 |

已知误报：

```text
hard/real1 = 0.7466 → forged（应为 real）
```

已知保守处理：

```text
easy/fake1 = 3.9037 → suspicious（没有误判 authentic）
```

## 同步内容

- `src/inference/remote.js`：视频分数方向改为 `lower_is_suspicious`，三段阈值
- `.env.example`：新增 `VIDEO_FAKE_THRESHOLD` / `VIDEO_REAL_THRESHOLD`
- `stack-deploy`：新增 `--video-fake-threshold` / `--video-real-threshold`，自动写入 ECS env
- 线上 `/etc/auto-deploy/verispect-online.env`：已写入 1.0 / 4.0
- 线上 `verispect-online` 已重启
- health：`api/rds/redis/obs=ok`，`inference=remote`

## 结论

这是**实验阈值**，不是 模型侧正式校准结果。  
比旧逻辑好的一点是：不再把 3.90 的 fake1 直接判成 authentic；代价是 0.7466 的 real1 会误报 forged。

下一步需要 模型侧提供更多带标签视频和正式阈值；在此之前，视频结论应标“实验阈值/仅辅助筛查”。
