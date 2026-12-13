# 代码快照说明

这些文件是验证环境 `demo1` 的只读快照，方便复现，不代表本仓库已经接入模型。

| 文件 | 作用 |
|---|---|
| `server.js` | BFF：上传、分析、报告、OBS、证据生成、四维分析调用 |
| `remote.js` | 远程模型适配：视频+音频并行、阈值、融合 |
| `forensics.js` | ffprobe 元数据 + 窗口时序 + 四维融合 |
| `evidence.js` | ffmpeg 关键帧、音频/音轨频谱 |
| `obs.js` | OBS 上传、bucket 探活 |
| `health.js` | RDS/Redis/OBS 探活 |
| `result.html` | C 报告页动态 evidence/四维渲染 |
| `stack-deploy.py` | ECS/RDS/Redis/OBS 一键部署 |
| `destroy-stack.py` | 栈销毁编排 |
| `destroy-obs.py` | 版本化 OBS 桶清空并销毁 |
| `env.example` | 环境变量模板，无真实密钥 |
| `package.json` / `package-lock.json` | 依赖快照 |

`env.example` 中所有密钥字段为空；真实 `.env` 未上传。
