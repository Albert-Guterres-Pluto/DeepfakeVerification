# VeriSpect 验证产物 · 2026-12-13

本目录只包含验证过程、证据和代码快照，不包含 Token、密码、AK/SK、`.env`、原始音视频、模型权重或 `node_modules`。

## 目录

```text
docs/          验证记录、阈值、四维认证、云上部署、前后端联调
screenshots/   C 前端、报告页、证据链、动态关键帧/频谱截图
scripts/       validate-evidence.js 自动化验证脚本
code/          本次验证使用的 BFF/证据/四维分析/部署脚本快照
reports/       线上真实报告 JSON（5 份代表性样本 + 全量 13 份汇总）
manifest.json  文件 SHA-256 清单
```

## 全量验证

- [13 份音视频全量报告](docs/full-assets-20261213.md)
- [全量结果 JSON](reports/all-assets-20261213.json)
- [13 份完整报告 JSON](reports/full/)
- [展示视频](screenshots/VeriSpect-demo-20261213.mp4)

本次全量验证暴露了两个非模型问题：四维加权会稀释单模态高风险；音频模型在城南/外公半合成样本上 raw 分数低于原声。详见全量报告。

## 线上验证环境

以下是 2026-12-13 全量验证时的环境，验证结束后已销毁，保留 VPC：

```text
前端 / BFF: http://119.3.224.237:8080/
health:     api/rds/redis/obs = ok, inference = remote
ECS:        119.3.224.237 / 10.254.1.12
RDS:        10.254.1.185:3306
Redis:      10.254.1.142:6379
OBS:        verispect-evidence-3afbc2
```

这些是验证环境的资源地址，不含登录凭据。

## 关键结果

### 音频

```text
JW-20261213-6FB7
forged, TTS 短音频
timeline 2, segments 2
```

### 视频 + 音频 + 四维

```text
JW-20261213-91F9
hard/fake1.mp4
视觉 90 / 音频 2 / 时序 16 / 元数据 0
加权 38.5% → suspicious
```

四维权重：

```text
视觉 38% / 音频 27% / 时序 23% / 元数据 12%
```

### 视频阈值

```text
VIDEO_FAKE_THRESHOLD=1.0
VIDEO_REAL_THRESHOLD=4.0
```

已知误报：

```text
hard/real1 raw 0.7466 → 视频分支 forged
```

## 验证脚本

```powershell
node scripts/validate-evidence.js http://119.3.224.237:8080 JW-20261213-91F9
```

脚本检查：

- 真实模型报告
- timeline 非空
- 四维 modalities：video/audio/temporal/metadata
- ffprobe technical metadata
- 视频关键帧 HTTP 200
- 视频音轨频谱 HTTP 200 且为 image/*

## 说明

- 这个仓库原本是 `model_not_configured` 的工程脚手架；本目录是验证过程产物，不是模型权重仓库。
- 视频窗口级分数、音频抽轨、时序/元数据计算均在 BFF 侧完成。
- 人脸框/热力图模型未提供坐标，因此没有伪造框。
- 阈值仍是实验值，正式交付前需要 A 提供更多标注数据和校准结果。
