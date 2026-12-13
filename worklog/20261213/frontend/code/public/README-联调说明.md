# 前端联调说明

这份是给接手联调的同学看的。**代码一行没改，接口一个没接**，页面现在跑的是写死的演示数据。
下面说清楚：怎么跑、数据在哪、要改成什么。

---

## 一、先跑起来

双击 **`启动前端.bat`**，浏览器会自动打开 `http://localhost:8000`。

它做两件事：用 Python 起一个静态服务、然后打开首页。关窗口就停。

不要直接双击 `index.html` —— `file://` 协议下接口请求会被浏览器拦，后面联调会很麻烦。

没有 Python 的话：`py -m http.server 8000` 或者 `npx serve .` 都行。

---

## 二、目录和职责

```
C-frontend/
├── 启动前端.bat          本地静态服务器
├── index.html            检测中心（首页）
├── result.html           分析报告
├── history.html          检测记录
├── model.html            模型能力
├── cloud.html            云上架构
├── brand.html            队徽与视觉规范（不是产品页，可不看）
├── palette.html          配色方案对照（同上）
└── assets/
    ├── data.js           ★ 所有演示数据都在这里
    ├── ui.js             公共函数（记录存取、主题、布局）
    ├── style.css         全部样式
    └── brand/*.svg       队徽
```

纯静态，没有构建步骤，没有依赖。改完刷新浏览器就生效。

---

## 三、数据从哪来

**全部来自 `assets/data.js`。** 页面不请求任何接口。

| 变量 | 用途 |
|---|---|
| `window.CASES` | 三份检测结果的完整数据，键是 `face-swap` / `voice-clone` / `authentic` |
| `window.RECENT` | 检测记录页里的 5 条演示数据 |
| `window.LEVEL_HINT` | 三级结论下面那行大白话 |
| `window.STAGE_NAMES` | 五阶段的显示名 |
| `window.TREND` | 首页「近 7 日态势」的柱状图 |
| `window.MODELS` `DATASETS` `METRICS` | 模型能力页 |
| `window.CLOUD` | 云上架构页 |

`CASES` 里每份数据的结构（页面就是按这个渲染的）：

```
caseNo / file{name,sizeLabel,duration,durationLabel,kind,sha256}
level("DANGER"|"CAUTION"|"SAFE") / verdictLabel / verdictShort / tone / risk
fakeProbability(0-100) / threshold
summary / action
segments[]   {start,end,score,label}     秒
timeline[]   {t,value}                    时间-置信度曲线
modalities[] {id,label,score,weight,note,value,status}  四模态
reasons[]    {title,detail,metric,value,severity,modality}
checks[]     {key,value,status}
evidence{frames[],spectrogram,notes[]}
models{vision,audio,fusion}
chain{region,object,database,cache,inference,signature,retention}
```

---

## 四、接真接口要改的地方

### 1. 发请求

`index.html` 里 **`run()`**（约第 477 行）是「开始鉴别」的全部流程。现在它只是等待、点亮五个阶段、然后弹窗。

要改成：

- 拿到用户选的文件（`el.file.files[0]`，演示样本没有真实文件，需要另处理）
- 按扩展名判断走 `/v1/infer/audio` 还是 `/v1/infer/video`
- `fetch(baseUrl + path, { method: "POST", headers: {...}, body: file })`
  请求体是**文件原始字节**，不是 FormData，不是 JSON
- 拿回 `score` 后，构造一份 `CASES` 那种结构的结果对象

### 2. 显示

`index.html` 的 **`showResult(doc, quick, rec)`**（约第 541 行）负责弹窗。
`result.html` 开头读 `?case=` 参数，从 `CASES` 里取数据渲染。

如果接口只返回 `score`，最简单的做法是：在 `data.js` 里放一个「空壳模板」，把 `score` 填进去，其余字段继续用演示值，并在页面上标明哪些是演示数据。

### 3. 上传限制

`index.html` 第 332 行 `MAX_BYTES = 200 * 1024 * 1024`，要改成 **32 MiB**，
对应的文案（拖拽框下面那行「不超过 200 MB」）也要一起改。

### 4. 进度条

第 318 行 `STAGE_RATIO = [0.12, 0.18, 0.46, 0.09, 0.15]` 是按总耗时分配的假比例。
真接口的耗时要几十秒，这段逻辑要换成真实进度或者干脆改成不确定进度条。

---

## 五、接口本身的注意事项（来自服务方说明 + 实测）

| 项 | 情况 |
|---|---|
| 音频 | `POST /v1/infer/audio`，**分数越高越偏伪造** |
| 视频 | `POST /v1/infer/video`，**分数越高越偏真实**（方向相反），目前只看开头 2 秒 |
| 上限 | 32 MiB；单次执行超时 180 秒 |
| 返回 | `{modality, model_id, score, score_description, elapsed_ms}`，**没有 label** |
| 阈值 | 尚未评测确定 |

**两个实测到的问题：**

1. **令牌 401**：说明文档里那个 Bearer 令牌已经失效（三种写法、1KB 小文件都试过），需要重新发。
2. **没有 CORS 头**：`OPTIONS` 预检返回 405，响应里没有 `Access-Control-Allow-Origin`。
   浏览器跨域请求会被拦住，需要在服务端加：

```python
from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_methods=["POST", "OPTIONS"], allow_headers=["*"])
```

或者把前端静态文件挂到同一个服务下（同源，就不需要 CORS）。

---

## 六、检测记录

记录存在浏览器 **localStorage**（键名 `dfv.history`），不落服务器。

- 换台电脑打开，记录页只有 5 条演示数据，这是正常的
- 每次检测完成后 `run()` 里会调 `window.addHistory(rec)`
- 记录页 和 首页「最近鉴别」都是 `window.allRecords()` = 本机记录 + 演示数据

接真接口后，`rec.caseNo` 建议换成服务端返回的编号（如果有）。

---

## 七、别做的事

- **不要把令牌写进代码提交**。要配置就放 `assets/config.js`，并加进 `.gitignore`
- 不要把演示数据里的数字（92.4%、47.6%）当成实测结果写进材料
- 页面上的「演示数据」标签不要随手删掉 —— 现在每一块都是模拟的

---

## 八、改完怎么验证

1. 起本地服务，打开首页
2. 选一个文件 → 开始鉴别 → 看五阶段是否按真实耗时走
3. 弹窗里的分数应该和接口返回一致
4. 点「查看详细报告」，确认报告页没有报错
5. 回到检测记录页，确认多了一条

如果哪一步对不上，先看浏览器控制台（F12）—— 跨域、401、413 都会在那里报出来。
