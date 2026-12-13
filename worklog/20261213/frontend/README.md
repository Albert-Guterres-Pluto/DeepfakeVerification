# 前端创建流程

## 第一版

C 提供的第一版是纯静态前端：

```text
CASES 写死报告
localStorage 存历史
任意上传都套 face-swap 样例
五阶段进度是定时器
云上架构是静态图
```

页面：

```text
index.html     检测中心
result.html    报告页
history.html   检测记录
model.html     模型能力
cloud.html     云上架构
brand.html / palette.html  品牌与配色
```

## 接入 BFF 后

新增 `assets/api.js`，页面从静态数据切到真实接口：

```text
/api/health
/api/upload
/api/analyze
/api/reports
/api/reports/:id
/api/reports/:id/export
/api/reports/:id/feedback
```

### index.html

- 上传上限 200 MB → 32 MiB
- 格式收窄为 MP4 / WAV
- 真实 `API.upload → API.analyze`
- 最近记录跳 `result.html?id=`
- 弹窗动态显示“演示数据/真实模型”

### result.html

- 支持 `?id=<reportId>`
- 真实报告、动态时序脚注、动态模态标题
- 四维认证卡片
- 真实关键帧和频谱图
- 导出/反馈走真实 API
- 没有真实人脸框时不画假框

### history.html

- 从 `/api/reports` 读记录
- 报告库 status 行
- 证据链弹窗
- 记录链接走报告 ID

### cloud.html

- 删除规划中的 WAF / 网关 / LTS
- 只保留实际部署：
  ```text
  ECS + BFF / RDS / OBS / Redis / ModelArts
  ```
- health 每 5 秒刷新
- 状态和架构框由 health 驱动

## 未改

- `style.css` 的明暗主题、老年模式、品牌视觉
- `ui.js` 的 localStorage 工具
- `model.html`、`brand.html`、`palette.html`
- 演示样本 `CASES`
- 首页近 7 日趋势仍为静态数据

## 目录

```text
docs/         联调说明、第一版到当前变更记录
screenshots/  检测中心、报告、历史、证据链
code/         当前 public/ 前端源码
```

完整变更见：

```text
docs/frontend-changelog.md
```
