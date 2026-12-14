# VeriSpect Node 产品

这是实际运行的 Node BFF + C 前端，不是 `src/` 下的 Python 接口脚手架。

## 启动

```powershell
cd app
npm ci
copy .env.example .env
# 填写 RDS / Redis / OBS / 模型隧道
npm start
```

## 一键本地演示

双击：

```text
app\start-demo.bat
```

按提示输入：

```text
MODEL_API_BASE
MODEL_API_TOKEN
```

脚本会：

1. 检查 `/openapi.json`
2. 设置 `remote` + `json` 本地模式
3. 启动 BFF
4. 等 health 出现 `inference=remote`
5. 打开浏览器

不需要 RDS、Redis、OBS。

默认：

```text
http://127.0.0.1:8080
```

只跑本地 mock：

```env
STORAGE_MODE=json
INFERENCE_MODE=mock
```

## 测试

```powershell
npm test
```

当前覆盖：

- `tests/health.test.js`：RDS/Redis 健康聚合
- `tests/remote.test.js`：视频+音频报告、视频阈值、音频判定
- `tests/forensics.test.js`：ffprobe 事实解析、元数据风险、时序风险

## 入口

```text
server.js                 HTTP 路由、上传、分析、报告
src/inference/remote.js   远程模型适配、视频/音频并行
src/forensics.js          四维认证：视觉/音频/时序/元数据
src/evidence.js           ffmpeg 关键帧、频谱
src/obs.js                OBS 上传/探活
src/health.js             RDS/Redis/OBS 探活
public/                   C 前端
db/schema.sql             RDS schema
```

## 注意

- `.env` 不提交；`app/.env.example` 只有占位符。
- `data/`、`node_modules/`、`public/evidence/` 不提交。
- 视频阈值是实验值，见 `validation/20261213/docs/video-threshold-20261213.md`。
- 音频模型对部分中文合成样本仍不可靠，见 `validation/20261213/docs/four-dimensional-20261213.md`。
