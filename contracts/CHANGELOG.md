# 契约变更记录

格式：每个版本写清楚「改了什么 / 为什么 / 谁要跟着改」。改契约必须在这里留痕。

## 1.0 — 未发布（第 1 周）

初版。相比最初口头约定的 `{label, score, evidence, message}`，有六处调整，
都是**现在改免费、第 3 周改要返工**的地方：

1. 原四个字段**保留**，整体收进 `result` 对象。前端渲染代码不用为骨架调整，
   只是取值路径从 `r.label` 变成 `r.result.label`。
2. 新增 `stages`（五阶段状态数组）。没有它，进度条只能靠定时器假装，
   演示时后端一慢就露馅。
3. `evidence` 从自由中文串改成 `{code, severity, start_ms, end_ms}`。原方案会让
   A 写 UI 文案、C 猜文案，必然出现三套措辞。现在 A 只出 code，文案在
   `evidence_codes.json` 里统一。
4. 新增 `label: "unknown"` 和顶层 `error`。原来只有 fake/real 两种返回，
   文件太大、格式不支持、推理超时无处可去，前端必然崩。
5. 新增 `threshold`（判定阈值）、`modality`（audio/video/av）、
   `contract_version`、`disclaimer`。
6. `score` 语义定为 **P(fake) ∈ [0,1]**，`label` 由 `score >= threshold` 推导。

**谁要跟着改**：A 的 mock 适配器按新结构返回；C 的页面从 `result` 里取值、
按 `evidence_codes.json` 渲染中文；B 的接口原样透传，不做字段增删。
