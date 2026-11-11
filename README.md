# DeepfakeVerification

音视频深度伪造检测项目，用于第十一届华为 ICT 大赛中国创新赛赛题一：基于华为云产品打造 AI 创新应用。

## 项目现状

已确定参赛赛题及音视频深度伪造检测方向。已搭建可运行的后端工程骨架；目标用户、应用场景、创新点、正式功能范围及模型方案仍待团队确认。当前没有真实检测能力。

## 本地启动

需要 Python 3.11 或更高版本。在项目根目录执行：

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
.venv\Scripts\python -m uvicorn deepfake_verification.api:app --reload --host 127.0.0.1
```

macOS/Linux 将 `.venv\Scripts\python` 替换为 `.venv/bin/python`。
启动后访问 <http://127.0.0.1:8000/docs> 查看接口文档。
`/healthz` 返回 200；由于尚未接入模型，`/readyz` 和检测入口返回 503。

```powershell
.venv\Scripts\python -m pytest
.venv\Scripts\python -m ruff check src tests
.venv\Scripts\python -m ruff format --check src tests
```

目录职责、接口边界及接入步骤见 [工程骨架说明](docs/architecture.md)。

## 项目资料

- [赛题一与初赛要求](docs/competition-track-1.md)：官方规则摘要、模板1栏目、初赛证据清单及团队待决事项。
- [官方初赛空白模板](docs/templates/track-1-preliminary-template.docx)：填写和提交时以组委会最新发放的模板为准。
- [论文与工具资料](reference/README.md)：入门阅读、检测工具和开源项目参考。
- 参考资料中的 PDF、源码 ZIP 和网页快照仅保留本地，不随 Git 上传；可通过索引中的原始链接或下载脚本获取。
- [检测模型考察与选型分析](docs/model-selection-review.md)：较新候选、经典对照、许可限制与实际验证方案，尚未正式选型。
- [音频与通用视频调研入口](docs/audio-video-research-entrypoints.md)：当前调研方向，含论文、代码、权重、推理及评测入口；优先阅读。

## 协作约定

- 从主分支创建功能分支，通过 Pull Request 合并改动。
- 提交中说明改动目的和验证方式。
- 不提交密钥、访问令牌、个人敏感信息、原始数据集或模型权重。
- 引入代码、模型和数据时记录来源及许可。
- 使用 CodeArts 等工具时，以团队已确认的需求为开发边界。规划建议先讨论；审阅任务默认只给反馈，按明确指示再修改。
