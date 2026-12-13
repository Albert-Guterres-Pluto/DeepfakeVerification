# 视频 + 音频同步检测（2026-12-13）

## 流程

```text
MP4 上传
→ OBS 落盘
→ ffmpeg 抽取 16kHz 单声道 WAV
→ 并行调用 /v1/infer/video + /v1/infer/audio
→ 合并视觉/音频分数
→ RDS 落库
→ 生成关键帧 + 视频音轨频谱
→ C 报告页显示双模态
```

## 融合规则

视觉权重 65%，音频权重 35%。

判定：

```text
视频 forged + 音频 forged          → forged
视频 forged + 音频 authentic       → suspicious（结论冲突）
视频 authentic + 音频 authentic    → authentic
任一路 suspicious                  → suspicious
```

`fakeProbability` 用两路模态加权，不把单路分数硬说成最终概率。

## 实测

`hard/fake1.mp4`：

```text
video raw = 0.8441  → visual forged
audio raw = 0.0223  → audio authentic
combined  = 59.3%   → suspicious（音视频结论冲突）
modalities = 2
frames = 2
spectrum = /evidence/JW-20261213-ADF5/spectrum.png
reasons = 3
```

报告：

`JW-20261213-ADF5`

## 证据动态化

- 证据时序脚注按窗口数量/最低置信度/可疑段生成
- 视频关键帧：ffmpeg 真实抽帧
- 视频音轨频谱：ffmpeg `showspectrumpic`
- 显卡无关键帧时明确显示“未生成”
- 没有真实人脸框时不伪造 box

## 验证

```powershell
node scripts/validate-evidence.js http://119.3.224.237:8080 JW-20261213-ADF5
```

检查项：

```text
report is real model
timeline has windows
video has keyframes
frame HTTP 200
video audio spectrum image
video audio spectrum HTTP 200
video audio spectrum is image
```

全部通过。

## 已知限制

- 音视频结论冲突时只判 suspicious，不强行 forged
- `hard/real1` 视频单路 0.7466 会落入视频 forged，音频若为 authentic 会变成 suspicious（比直接 forged 更保守）
- 音频模型对部分半合成样本仍不稳定
- 人脸框/热力图仍未输出
