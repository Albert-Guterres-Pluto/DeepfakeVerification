# 工程骨架

当前采用 Python 3.11+、FastAPI 和 src 包布局，先提供可安装、可启动、可测试的后端基础。
这不是最终产品技术选型，也没有完成检测模型、上传、持久化或华为云接入。

## 目录职责

- `src/deepfake_verification/api.py`：HTTP 路由及应用工厂。
- `src/deepfake_verification/schemas.py`：接口数据契约。
- `src/deepfake_verification/detectors/`：检测适配器协议，后续分别接入音频与视频模型。
- `tests/`：接口行为测试，确保未配置模型时不会返回虚构预测。
- `docs/`：赛题、选型调研及工程文档。
- `reference/`：资料索引和下载脚本；下载的论文、源码包、网页保留本地。
- `.github/workflows/ci.yml`：Python 3.11/3.12 检查和测试。

## 当前接口

| 方法 | 路径 | 行为 |
| --- | --- | --- |
| GET | `/healthz` | 进程存活，200 |
| GET | `/readyz` | 检测尚不可用，503 |
| GET | `/api/v1/capabilities` | 列出 audio/video，available 均为 false |
| POST | `/api/v1/detections/{modality}` | 预留检测入口，合法类型返回 503，不接收或存储媒体 |
| GET | `/docs` | 交互式 OpenAPI 文档 |

检测接口当前没有上传请求体契约；调用方不要据此开发上传流程。
`DetectionResult` 是模型适配器内部契约，保留原始 score、方向说明和模型版本，
不把未经校准的分数标为概率。正式阈值、结果类别和融合策略需依据真实评测确定。

## 后续接入顺序

1. 确定具体模型、许可、权重来源和可复现运行环境。
2. 在独立适配器中实现预处理和推理，并加入小样本集成验证。
3. 确定媒体大小、格式、时长限制，再实现上传和任务处理。
4. 根据已确认场景接入界面、存储及华为云服务。

项目尚未选择开源许可证；第三方资料及模型遵循各自许可。
