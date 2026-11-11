# modelarts/ — A 检测线

**所有者：A。** 只有 A 在这个目录里改代码。

## 放什么

- 推理适配器：先返回假结果的 `mock_adapter`，后期换成真模型调用。
- 证据融合规则：把各模态的原始判断合成 `score` 和 `evidence` 列表。
- 模型调用封装（ModelArts 侧）。

## 不放什么

- 前端文案。中文文案在 `contracts/evidence_codes.json`，这里只输出 `code`。
- 数据集、模型权重、原始音视频（`.gitignore` 已挡，走对象存储）。

## 第 1 周交付

- `mock_adapter.py`：输入一个 `case_id`，返回
  `contracts/examples/detection_result.fake.json` 里的内容，字段一个不多一个不少。
- 公开数据集清单 + 模拟通话片段构造计划（写进 `eval/README.md` 的计划表）。

## 硬约束

- 返回值必须能过 `contracts/detection_result.schema.json`。
- 融合阶段的输入输出要能单独跑，不要和"上传""解封装"耦合在一起 ——
  否则换真模型时整条链路都要动。

## 技术选型

**未定。** 先不要引入框架、依赖管理工具或 ModelArts SDK，等骨架跑通再定。
