# C 前端变更记录：第一版 → 2026-12-13

## 总览

第一版是纯静态演示：

```text
CASES 写死报告
localStorage 存历史
上传任意文件都映射到 face-swap
五阶段进度是定时器
云上架构是静态示意图
```

当前版本：

```text
真实 BFF /api/upload、/api/analyze
真实报告 /api/reports/:id
真实历史 /api/reports
OBS / RDS / Redis health 实时刷新
四维认证、音视频双证据、关键帧/频谱
```

## 文件级变更

```text
新增  assets/api.js                  BFF 适配层
修改  assets/data.js                 CLOUD 服务清单
修改  index.html                     上传/分析/历史
修改  result.html                    真实报告/证据/导出/反馈
修改  history.html                   报告库/证据链
修改  cloud.html                     实际架构/health
未改  assets/style.css               视觉体系保持
未改  assets/ui.js                   localStorage 工具保持
未改  model.html / brand.html / palette.html
```

Diff 规模：

```text
6 files changed, 615 insertions(+), 131 deletions(-)
+ assets/api.js 183 行
```

## 1. 首页 index.html

### 上传

- 上限从 200 MB 改为 32 MiB
- 格式从 MP4/MOV/WAV/MP3/M4A 等收窄为 MP4/WAV
- 任意文件不再映射到 `face-swap`
- 新增 `state.file`，真实文件走 `API.upload`

### 分析

- `run()` 从“定时器模拟五阶段”改为：
  ```text
  API.upload → API.analyze → CASEFromReport
  ```
- 上传/解封装/推理阶段按真实请求推进
- 失败显示 BFF 返回的错误码和消息
- 最近记录链接优先使用 `result.html?id=<reportId>`

### 文案

- “检测结果为模拟数据” → “结果仅作辅助筛查”
- 弹窗标题从固定“演示数据”改为动态“演示数据/真实模型”
- 底部说明改为 Mock/真实模型标识见报告

### 保留

- 三个演示样本仍走 `CASES`，不调用 BFF
- 近 7 日风险态势仍是静态 `TREND`
- 快速筛查样本仍不调用模型

## 2. 报告页 result.html

### 数据

- IIFE 改为 async
- 支持 `?id=<reportId>`
- 优先 `GET /api/reports/:id`
- 失败回退 sessionStorage 缓存
- 仍兼容 `?case=<sampleKey>` 的演示报告

### 展示

- 顶部动态显示“演示数据/真实模型”
- 报告顶部文案随真实/演示切换
- 分数标题支持 `综合风险分`，不再一律叫“伪造概率”
- 章节标题按模态数量动态显示：
  ```text
  单模态 / 音视频双模态 / 三维认证 / 四维认证
  ```
- 证据时序脚注改为按窗口数、最低置信度、可疑段动态生成
- 四维卡片使用真实 `modalities`，支持 1–4 个维度
- 音频显示原始 raw%（如 0.3%），不再把低分统一显示成风险带 10

### 证据

- 视频关键帧支持真实图片 `evidence.frames[].image`
- 有真实帧时显示检材画面；没有真实框时不伪造人脸框
- 音频/视频音轨频谱支持 `evidence.spectrogram.image`
- 视频没有音轨频谱时明确说明，不再误写“无视频流”

### 操作

- 导出走 `GET /api/reports/:id/export`
- 反馈走 `POST /api/reports/:id/feedback`
- 演示报告仍保留本地 JSON 导出

## 3. 历史页 history.html

- 数据源从 `localStorage.allRecords()` 改为 `GET /api/reports?limit=100`
- 失败时回退 localStorage
- 新增报告库状态行：
  ```text
  存储 / RDS / Redis / 模型 / 报告数
  ```
- 记录链接优先 `result.html?id=<reportId>`
- 新增“证据链”入口和弹窗：
  - 报告编号
  - 数据库
  - 缓存
  - 对象存储
  - 推理端点
  - 证据摘要
  - 留存策略
  - 模型
  - 处理耗时
- 文案从“演示数据”改为“报告库”

## 4. 云上架构 cloud.html

- 删除 WAF、API 网关、编排服务、云日志、对象存储占位等规划项
- 数据流改为当前真实结构：
  ```text
  C 前端 → ECS + Node BFF → RDS
  OBS → Redis → ModelArts
  ```
- 服务清单只保留实际部署：
  ```text
  ECS + Node BFF
  RDS for MySQL
  OBS
  DCS Redis
  ModelArts
  ```
- 新增实时 health 表：
  - API/BFF
  - RDS
  - OBS
  - Redis
  - 推理引擎
  - 报告存储/数量
  - 原始 health JSON
- 每 5 秒刷新，使用 `cache: no-store`
- 架构框和服务清单状态由 health 实时驱动，不再写死“已接入”
- 云日志、WAF 不再展示

## 5. 数据层 assets/data.js

`window.CLOUD` 从 7 项规划清单改为 5 项实际清单，删除：

```text
云日志 LTS
WAF / API 网关
容器/云服务器旧命名
```

保留 `CASES / RECENT / TREND / MODELS` 作为演示样本数据。

## 6. 新增 assets/api.js

统一 BFF 适配：

```text
health()
upload(file)
analyze({uploadId, kind, mode})
reports(limit)
report(id)
exportUrl(id)
feedback(id, verdict, note)
CASEFromReport(report)
recordFromReport(report)
rowsFromReports(reports)
saveReport/savedReport
```

前端只调 BFF，不接触模型地址、Token、RDS、Redis。

## 7. 没有改的部分

- `assets/style.css` 未改，明暗主题/老年模式/品牌视觉保持第一版
- `assets/ui.js` 未改
- `model.html`、`brand.html`、`palette.html` 未改
- 演示样本 `CASES` 仍保留，用于无模型时展示页面
- 近 7 日趋势仍是静态演示数据

## 8. 当前已知问题

- 演示样本按钮仍不调用真实模型
- 首页趋势图仍是静态 `TREND`
- 音频模型对部分中文合成样本漏判
- 视频阈值 1.0/4.0 是实验值
- 关键帧没有真实人脸框/热力图坐标
- 旧报告没有关键帧/频谱，只有新报告生成

## 线上地址

```text
http://119.3.224.237:8080/
http://119.3.224.237:8080/cloud.html
http://119.3.224.237:8080/history.html
```
