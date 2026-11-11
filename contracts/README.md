# contracts

接口契约，**唯一的事实来源**。页面展示什么、接口返回什么、模型输出什么，都以这里为准。

## 文件

| 文件 | 用途 |
|---|---|
| `detection_result.schema.json` | 检测结果的唯一格式定义 |
| `evidence_codes.json` | 可疑点代码表（code → 中文模板 → 产出阶段） |
| `examples/detection_result.fake.json` | 第 1 周固定返回值，前端和后端都对着它开发 |
| `CHANGELOG.md` | 契约变更记录，改契约必须在这里留痕 |

## 三条规矩

1. **字段必须完全一致。** 前端展示、后端返回、模型输出，三者对不上就是 bug；
   契约里没有的字段一律不许出现。
2. **先改契约，再改代码。** 改契约 = 升版本号 + 写 CHANGELOG + 两人同意。
3. **可疑点传 code，不传文案。** 模型只输出 `code`（见 `evidence_codes.json`），
   中文由前端按表渲染。模型不写文案，页面不硬编码文案。

## 结果长什么样

见 `examples/detection_result.fake.json`，要点：

- `stages`：五个阶段各自的真实状态，进度条读这个，不读定时器。
- `result.label`：`fake` / `real` / `unknown`，**`unknown` 必须存在** ——
  文件太大、格式不支持、推理超时都走它，不能假装成 `real`。
- `result.evidence[].code`：可疑点代码，配 `start_ms` / `end_ms` 给时间轴用。
- `result.disclaimer`：免责声明常驻，不允许前端自己拼。

## 尚未冻结

请求侧还没定：文件怎么传进来、任务怎么发起、进度怎么推回来。这些**等技术选型确定后**
再补 `request.schema.json` 和 `stage_event.schema.json`。

在此之前第 1 周只保证**结果格式**不变。谁要在请求侧加东西，先提契约变更，
别自己在前端或后端悄悄加参数。
