# 全量音视频素材验证 · 2026-12-13

## 范围

- 音频：6 份（3 份原声 + 3 份半合成）
- 视频：7 份（easy/hard，含真实、伪造、半合成）
- 全部通过线上 BFF 上传、分析、入库
- 线上地址：http://119.3.224.237:8080
- 生成时间：2026-12-13T22:22:25.5780419+08:00

> 超过 32 MiB 的原始素材使用副本：来自外公原声使用 16 kHz 单声道副本；easy/real1 使用前 60 秒副本。表中已标注。

## 结果

| 素材 | 标签 | raw | audio raw | risk | verdict | report |
| --- | --- | ---: | ---: | ---: | --- | --- |
| audio-real-12月6日 | 真实 | 0.3317887485027313 | — | 0.08 | authentic | JW-20261213-F3E252 |
| audio-half-12月6日 | 半合成 | 0.9439255595207214 | — | 0.7645 | forged | JW-20261213-66FEC3 |
| audio-real-城南送别 | 真实 | 0.008005296811461449 | — | 0.08 | authentic | JW-20261213-5DFD9D |
| audio-half-城南送别 | 半合成 | 0.0030064561869949102 | — | 0.08 | authentic | JW-20261213-B01605 |
| audio-real-来自外公(16k copy) | 真实（16k 副本） | 0.09219392389059067 | — | 0.08 | authentic | JW-20261213-F1FC9D |
| audio-half-来自外公 | 半合成 | 0.08035749942064285 | — | 0.08 | authentic | JW-20261213-D3C4AA |
| video-easy-fake1 | 伪造 | 3.9037437438964844 | 0.03555670753121376 | 0.2821 | authentic | JW-20261213-BB4B32 |
| video-easy-fake2 | 伪造 | 0.6036695241928101 | 0.011922996491193771 | 0.4619 | suspicious | JW-20261213-996120 |
| video-easy-half | 半合成 | 1.9200148582458496 | 0.005475243087857962 | 0.217 | authentic | JW-20261213-E35C6D |
| video-easy-real1(60s copy) | 真实（60s 副本） | 1.931454062461853 | 0.09698034077882767 | 0.289 | authentic | JW-20261213-6B8D76 |
| video-hard-fake1 | 伪造 | 0.8440918922424316 | 0.02229582890868187 | 0.4477 | suspicious | JW-20261213-37C2C6 |
| video-hard-real1 | 真实 | 0.7466309070587158 | 0.017875006422400475 | 0.4026 | suspicious | JW-20261213-D88CE1 |
| video-hard-real2 | 真实 | 4.534483909606934 | 0.6400097608566284 | 0.173 | authentic | JW-20261213-55E44D |

## 音频结论

- 12月6日原声：raw 0.3318，authentic，正确。
- 12月6日半合成：raw 0.9439，forged，正确。
- 城南送别原声：raw 0.0080，authentic；半合成 raw 0.0030，仍 authentic，漏判。
- 来自外公原声（16k 副本）：raw 0.0922；半合成 raw 0.0804，仍 authentic，漏判。
- 城南/来自外公的 fake raw 低于 real，阈值无法修；需要模型/域适配。

## 视频结论

- easy/fake2：视频模态 risk 0.9，最终 risk 0.4619，suspicious。
- hard/fake1：视频模态 risk 0.9，最终 risk 0.4477，suspicious。
- hard/real1：视频模态 risk 0.9，最终 risk 0.4026，误报 suspicious。
- easy/fake1：视频模态 risk 0.5，最终 risk 0.2821，authentic。
- easy/half：视频模态 risk 0.5，最终 risk 0.2170，authentic。
- hard/real2：视频模态 risk 0.1，最终 authentic，正确。

## BFF 融合问题

视觉单模态权重只有 38%，即使视频 risk 为 0.9：

```text
0.9 × 0.38 = 0.342
```

加上音频 0.1、时序和元数据后，四维加权仍可能低于 0.35，导致：

```text
视频模态高风险 → 整段 authentic / suspicious
```

这不是阈值没映射，而是**四维加权把单模态高风险稀释了**。

当前 BFF 行为：

```text
单模态：按 0.35 / 0.70 或 1.0 / 4.0 映射 risk
整段：四维加权后再判 authentic/suspicious/forged
```

所以同一个视频可能：

```text
视频模态 risk 0.9
最终 risk 0.4026
```

报告必须同时展示模态 risk 和整段 risk，不能只看最终 verdict。

## 建议

1. 增加“单模态高风险”规则：视觉/音频任一为 high 时，整段至少 suspicious。
2. 或改融合方式：max(weighted, max_modality_risk) 而不是纯加权。
3. 音频域适配仍需模型侧处理；城南/外公不是 BFF 能修的。
4. 视频指标应按“整段”和“窗口定位”分开报告，避免把四维融合结果当成模型准确率。

## 报告 ID

- audio-real-12月6日: JW-20261213-F3E252
- audio-half-12月6日: JW-20261213-66FEC3
- audio-real-城南送别: JW-20261213-5DFD9D
- audio-half-城南送别: JW-20261213-B01605
- audio-real-来自外公(16k copy): JW-20261213-F1FC9D
- audio-half-来自外公: JW-20261213-D3C4AA
- video-easy-fake1: JW-20261213-BB4B32
- video-easy-fake2: JW-20261213-996120
- video-easy-half: JW-20261213-E35C6D
- video-easy-real1(60s copy): JW-20261213-6B8D76
- video-hard-fake1: JW-20261213-37C2C6
- video-hard-real1: JW-20261213-D88CE1
- video-hard-real2: JW-20261213-55E44D
