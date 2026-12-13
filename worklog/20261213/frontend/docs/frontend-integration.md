# 前端接入说明

前端只和 Node BFF 通信：

```text
浏览器 → /api/* → Node BFF → 真实模型 / RDS / Redis
```

前端**不要**直接调用：

- Cloudflare 模型地址
- ModelArts
- RDS
- Redis
- 任何 Token / AK / SK

---

## 一、两种接入方式

### 方式 A：直接替换 `public/`

当前 BFF 直接托管 `public/`：

```text
public/index.html
public/app.js
public/styles.css
```

C 可以把构建产物放到 `public/`，然后：

```bash
npm start
```

访问：

```text
http://127.0.0.1:8080/
```

优点：

- 同源，不需要 CORS
- 不需要改 BFF
- 部署最简单

### 方式 B：C 用自己的 Vite/React 工程

开发时：

```text
前端 5173 → Vite proxy /api → BFF 8080
```

`vite.config.js`：

```js
export default {
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
  },
};
```

生产时把构建产物放进 `public/`，仍然同源部署。

---

## 二、必接接口

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/health` | 顶部状态卡 |
| GET | `/api/stats` | 首页统计 |
| GET | `/api/samples` | 演示样本列表 |
| GET | `/api/models` | 模型信息 |
| POST | `/api/upload` | 上传原始文件 |
| POST | `/api/analyze` | 发起分析 |
| GET | `/api/tasks/:id` | 查询任务进度 |
| GET | `/api/reports` | 历史报告 |
| GET | `/api/reports/:id` | 报告详情 |
| GET | `/api/reports/:id/export` | 导出 JSON |
| GET | `/api/reports/:id/report` | 可打印 HTML |
| POST | `/api/reports/:id/feedback` | 反馈 |
| DELETE | `/api/reports/:id` | 删除报告 |

---

## 三、上传：必须用原始字节，不是 FormData

`POST /api/upload`

请求头：

```text
Content-Type: audio/wav 或 video/mp4
x-file-name: sample.wav
x-file-type: audio/wav
```

请求体：

```text
文件原始二进制
```

不要用：

```js
new FormData()
```

正确写法：

```js
const res = await fetch('/api/upload', {
  method: 'POST',
  headers: {
    'Content-Type': file.type || 'application/octet-stream',
    'x-file-name': file.name,
    'x-file-type': file.type || 'application/octet-stream',
  },
  body: file,
});
const data = await res.json();
// data.upload.id
```

返回：

```json
{
  "ok": true,
  "upload": {
    "id": "up_xxx",
    "fileName": "sample.wav",
    "size": 209966,
    "sha256": "..."
  }
}
```

---

## 四、分析

`POST /api/analyze`

```json
{
  "uploadId": "up_xxx",
  "kind": "audio",
  "mode": "deep"
}
```

返回：

```json
{
  "ok": true,
  "taskId": "task_xxx",
  "task": {
    "status": "succeeded",
    "stage": "done",
    "percent": 100,
    "reportId": "JW-...",
    "driver": "redis"
  },
  "report": { },
  "demo": {
    "mode": "production",
    "note": "真实远程模型结果；阈值/校准状态详见报告中的 calibration 字段。"
  }
}
```

---

## 五、任务进度

`GET /api/tasks/:taskId`

返回：

```json
{
  "ok": true,
  "task": {
    "status": "processing",
    "stage": "inference",
    "stageLabel": "远程模型推理",
    "percent": 55
  }
}
```

注意：当前 `/api/analyze` 是同步的，真实模型跑完后才返回，所以前端拿到响应时通常已经 100%。  
要显示中间进度，需要以后改成异步任务队列。

---

## 六、报告数据结构

重点字段：

```text
id
isDemo
verdict: forged | suspicious | authentic
verdictLabel
confidencePercent
score
summary
file { name, size, type, kind, duration, sha256 }
modalities[]
segments[]
timeline[]
reasons[]
evidence { frames[], spectrogram }
models {}
chain { inference, database, cache, object, signature }
analysisScope
modelId
rawScore
modelLatencyMs
calibration
calibrationNote
```

真实远程模型报告：

```text
isDemo = false
modelId = nii-yamagishilab/...
chain.inference = remote · ...
```

说明：

- 音频模型只返回整段分数
- `timeline`、`segments` 可能为空
- 视频当前缺阈值，`VIDEO_CALIBRATION_REQUIRED` 会返回 422
- 不要把空时间轴渲染成“整段安全”
- 不要伪造时间轴/热力图

---

## 七、历史报告

列表：

```text
GET /api/reports?limit=20&verdict=all&q=关键词
```

详情：

```text
GET /api/reports/:id
```

导出：

```text
GET /api/reports/:id/export
```

打印页：

```text
GET /api/reports/:id/report
```

反馈：

```http
POST /api/reports/:id/feedback
Content-Type: application/json

{"verdict":"forged","note":"..."}
```

---

## 八、健康状态

`GET /api/health`

```json
{
  "checks": {
    "api": "ok",
    "rds": "ok",
    "redis": "ok",
    "inference": "remote"
  },
  "storage": {
    "driver": "RDS for MySQL",
    "reports": 2
  }
}
```

前端状态卡：

- `rds=ok` → 云数据库正常
- `redis=ok` → 缓存正常
- `inference=remote` → 真实远程模型
- `inference=demo-engine` → Mock

---

## 九、C 的交付检查

- [ ] 上传使用原始 body，不是 FormData
- [ ] 分析后拿 `report`
- [ ] 真实/Mock 有明确标识
- [ ] 空 timeline/segments 有提示
- [ ] 视频 422 有提示“阈值待校准”
- [ ] 历史报告走 `/api/reports`
- [ ] 导出走 `/api/reports/:id/export`
- [ ] 不直接调用模型地址
- [ ] 不在前端保存 Token
- [ ] 同源部署，生产不依赖 CORS

---

## 十、当前云端地址

```text
http://120.46.81.229:8080/
```

C 可以直接用它联调：

```text
http://120.46.81.229:8080/api/health
http://120.46.81.229:8080/api/reports
```

---

**一句话：C 只需要按 `/api/*` 接；上传用原始二进制 + `x-file-name`，分析拿 Report JSON；不要把模型地址、Token、RDS/Redis 暴露给前端。**
