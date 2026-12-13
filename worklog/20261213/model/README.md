# 模型接入与验证

## 定位

本区记录模型 **接口接入、阈值实验、证据生成和验证结果**，不是模型训练仓库。

以下内容由模型侧维护，本区只预留空间，不伪造：

```text
模型权重
训练代码
完整评测集
正式阈值
模型卡
```

当前模型服务由远程接口提供，BFF 通过环境变量读取地址和 Token；仓库内不保存真实凭据。

## 接口

```text
POST /v1/infer/audio
POST /v1/infer/video
Authorization: Bearer <token>
Content-Type: application/octet-stream
```

音频/视频均直接发送文件字节；单文件上限 32 MiB。

## 当前模型

```text
音频: nii-yamagishilab/wav2vec-small-anti-deepfake
      model_version = speech-context-v2
      分数越高越可疑

视频: D3/XCLIP-16
      model_version = patch-temporal-v2
      分数越低越可疑
```

## 视频阈值

当前实验三段阈值：

```text
score <= 1.0       → forged
1.0 < score < 4.0  → suspicious
score >= 4.0       → authentic
```

## 四维认证

```text
视觉 38%
音频 27%
时序 23%
元数据 12%
```

- 视觉/音频来自模型
- 时序来自窗口波动 + 音视频流起始/时长偏差
- 元数据来自 ffprobe 实际解析

## 音频验证结果

| 素材 | raw | 结果 |
|---|---:|---|
| 12月6日 原声 | 0.3318 | authentic |
| 12月6日 半合成 | 0.9439 | forged |
| 城南送别 原声 | 0.0080 | unknown（低置信） |
| 城南送别 半合成 | 0.0030 | unknown（低置信） |
| 来自外公 半合成 | 0.0804 | unknown（低置信） |

结论：

- 12月6日组有效
- 城南/来自外公存在漏判
- 城南 fake 0.0030 低于 real 0.0080，无法靠调阈值修复
- 低置信音频不再判 safe，改为 unknown

## 视频验证结果

| 样本 | raw | 当前判定 |
|---|---:|---|
| easy/fake1 | 3.9037 | suspicious |
| easy/fake2 | 0.6037 | forged |
| hard/fake1 | 0.8441 | forged |
| hard/real1 | 0.7466 | forged（已知误报） |
| hard/real2 | 4.5345 | authentic |

## 证据

- `src/evidence.js`：ffmpeg 关键帧、音频/音轨频谱
- `src/forensics.js`：ffprobe 元数据、时序、四维融合
- `scripts/validate-evidence.js`：报告/图片/四维检查
- `reports/`：5 份真实报告 JSON

## 预留空间

模型侧后续可以在此目录增加：

```text
model/weights/              权重（不要提交大文件到 git）
model/training/             训练/微调代码
model/eval/                 标注集和评测脚本
model/calibration/          正式阈值与 AUC/EER
model/model-card.md         模型卡
```

当前不包含模型权重，也不宣称音频模型已可交付。

## 已知问题

- 音频中文/音乐样本域不匹配
- 视频阈值是实验值
- 人脸框/热力图未输出
- 远程服务需要稳定隧道
