# 报告证据动态化验证（2026-12-13）

## 改了什么

### 1. 证据时序脚注不再写死

`public/result.html` 现在按真实窗口计算：

- 有可疑窗口：显示数量、红色区间说明
- 无可疑窗口：显示窗口总数、最低置信度、出现时间
- 无 timeline：显示“模型未返回窗口分数”

### 2. 视频关键帧来自真实检材

新增 `src/evidence.js`：

```text
视频：ffmpeg 按窗口/分段抽帧
→ public/evidence/<reportId>/frame-N.jpg
→ report.evidence.frames
```

C 报告页优先渲染真实帧图片；没有 `box` 时不画假框。

### 3. 音频频谱来自真实检材

```text
音频：ffmpeg showspectrumpic
→ public/evidence/<reportId>/spectrum.png
→ report.evidence.spectrogram.image
```

### 4. 失败时不再装成功

- 服务器无 ffmpeg：`evidence.generator=unavailable`
- 抽帧失败：`evidence.generator=failed`
- 页面显示“未生成关键帧/频谱”，不再写“已分析”

## 验证代码

```powershell
node scripts/validate-evidence.js http://119.3.224.237:8080 JW-20261213-D29B
node scripts/validate-evidence.js http://119.3.224.237:8080 JW-20261213-6FB7
```

检查：

- 报告是真实模型
- timeline 非空
- 视频 frames 非空且图片 HTTP 200
- 音频 spectrum 图片 HTTP 200 且 Content-Type 是 image/*

## 实测

视频：

```text
report = JW-20261213-D29B
kind   = video
frames = 2
frame-1.jpg / frame-2.jpg HTTP 200
chart note = 检测到 2 个可疑窗口...
```

音频：

```text
report = JW-20261213-6FB7
kind   = audio
spectrum = /evidence/JW-20261213-6FB7/spectrum.png
HTTP 200, image/png
```

## 依赖

线上 ECS 已安装 ffmpeg：

```text
/usr/bin/ffmpeg
ffmpeg version 4.4.2
```

`stack-deploy` 已加入 ffmpeg 安装步骤，后续新建 ECS 会自动安装；安装失败时证据图降级为 `unavailable`，不会伪造。
