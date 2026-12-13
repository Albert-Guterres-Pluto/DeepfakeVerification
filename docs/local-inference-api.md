# 本地模型推理接口

## 队友联调

使用运行方私下提供的 HTTPS 基地址和 Bearer 令牌。远程调用无需安装模型或 CUDA。两位队友均可使用已有 WAV 和 MP4 文件，在 PowerShell 中执行以下命令。临时公网地址仅在运行方的推理服务和隧道在线期间可用。

```powershell
$baseUrl = 'https://REPLACE-WITH-CURRENT-ENDPOINT'
$token = Read-Host '输入联调令牌' -MaskInput
curl.exe -i -H "Authorization: Bearer $token" -H "Content-Type: application/octet-stream" --data-binary "@sample.wav" "$baseUrl/v1/infer/audio"
curl.exe -i -H "Authorization: Bearer $token" -H "Content-Type: application/octet-stream" --data-binary "@sample.mp4" "$baseUrl/v1/infer/video"
Remove-Variable token
```

把文件名替换为实际路径。两次请求均应返回 HTTP 200 和对应模态的 JSON。测试可记录各时间窗口的原始分数与耗时。

## 接口与本机运行


这是供后端编写适配器的接口约定。监听地址为 `127.0.0.1:8011`。需启动服务、配置令牌和各自推理命令后才能调用。云端部署时替换基地址，并通过 HTTPS 传输。

| 方法 | Endpoint URL | 请求内容 |
| --- | --- | --- |
| POST | `http://127.0.0.1:8011/v1/infer/audio` | WAV 文件字节，短语音 |
| POST | `http://127.0.0.1:8011/v1/infer/video` | MP4 文件字节，画面分析 |

鉴权使用请求头 `Authorization: Bearer <token>`，token 与服务进程的 `LOCAL_INFERENCE_TOKEN` 一致。媒体直接作为请求体，`Content-Type: application/octet-stream`，单文件上限 32 MiB。

```powershell
curl.exe -X POST http://127.0.0.1:8011/v1/infer/audio -H "Authorization: Bearer $env:LOCAL_INFERENCE_TOKEN" -H "Content-Type: application/octet-stream" --data-binary "@sample.wav"
```

成功返回 HTTP 200 和 JSON，包含 `modality`、`model_id`、`score`、`score_description`、`elapsed_ms` 和 `windows`。每个窗口包含 `start_seconds`、`end_seconds` 和 `score`。视频另返回 `peak_gpu_allocated_mib`。

整段和每个窗口同时返回 `risk_level` 与 `risk_score`。两路都用 0.1、0.5、0.9 对应低、中、高复核优先级，未定档时两字段均为 `null`。分档值不能当作概率。阈值、兼容规则和接入示例见[队友联调说明](risk-fields.md)。

- 音频版 `speech-context-v2` 以 6 秒为一窗，最后一窗可以更短。每窗额外读取前后各最多 1 秒的语音，实际输入范围见 `context_start_seconds` 和 `context_end_seconds`。相邻窗口可能共享录音。顶层 `score` 取所有窗口中的最高分，分数越高越可疑。
- 视频版 `patch-temporal-v2` 分析第一条视频轨的全时长画面，每秒抽取 8 帧。每 6 秒窗口取 2 秒子片段分数的中位数。尾段不足 1 秒时，向前借用最多 2 秒内的画面，可能跨越上一窗口。补齐模型输入的重复帧不参与差分统计。窗口结束时间精度为 0.125 秒。顶层 `score` 取窗口最低分，分数越低越可疑。
- 视频响应保留 `model_id`，新增 `model_version`。前后端应按版本区分历史分数。采样不足 4 帧时，网关返回 HTTP 422 和 `insufficient_video_frames`。
- 顶层 `score` 仍为数值，但多窗口聚合改变了其统计含义。旧版阈值或基于首段的规则需要重新验证。当前输出原始分，暂不输出真假标签或校准概率。整个文件推理仍受 180 秒执行上限约束。

## 语音上下文对照（2026-12-13）

我们保留 AntiDeepfake Small 权重，推理时让模型听到跨越分窗边界的语音。对照使用 3 条原声的 61 个窗口和 2 个包含克隆语音的尾窗，其中 1 个跨越编辑边界。普通变调单独处理。以下阈值仅供对照，未用于线上判决。

| 诊断阈值 | 原声误报数，旧版 → 新版 | 含克隆的窗口漏报数，旧版 → 新版 |
| --- | ---: | ---: |
| 0.50 | 1 → 0 | 1 → 1 |
| 0.03 | 8 → 5 | 0 → 0 |

在原声的 54–58.91 秒区间，新版实际输入为 53–58.91 秒，分数从 0.835 降至 0.332。两个含克隆的窗口分别由 0.952、0.033 变为 0.944、0.038。窗口之间具有相关性，少量录音仅支持调试。新增上下文可能把邻近编辑的影响带入当前窗口，时间轴定位精度仍需验证。

## 视频轻量排序头实验（2026-12-13）

默认版本为 `patch-temporal-v2`。实验版 `linear-rank-v3` 冻结 XCLIP，提取 V2 分数、全局 D3 分数和第 3、12 层的时序差分、平均运动量、横向相邻图像块距离，共 8 个特征。在每窗内逐特征取中位数，使用训练集均值和标准差进行标准化。通过带 L2 正则的成对逻辑损失学习线性权重，同源编辑和整段生成两项任务等权。导出时将标准化合并进权重和偏置。分数可为负数，越低越可疑。

训练共用 36 条短视频，包括 12 对 DiffuEraser 源视频与编辑片，另有 6 条 TenK 实拍、3 条 Wan 和 3 条 Veo。下列数据共 83 条，均未用于拟合权重。前三组沿用 V2 的评估集，另加 12 组独立的 ProPainter 源视频与编辑片。新版本在三组上的 AUC 下降，目前仅用于对照实验。

| 验证集 | V2 AUC | V3 AUC | 同源排序正确数 V2 → V3 |
| --- | ---: | ---: | ---: |
| DiffuEraser | 0.646 | 0.597 | 10/12 → 9/12 |
| Wan / Veo | 0.694 | 0.778 | — |
| HunyuanVideo / CogVideoX | 0.947 | 0.917 | — |
| ProPainter | 0.542 | 0.514 | 7/12 → 5/12 |

项目提供实验参数 `scripts/video_head_v3.json`。在项目根目录、已配置模型的 PowerShell 环境中，以下命令仅为本次试跑设置排序头。使用网关时，应在启动进程前设置同一环境变量。

```powershell
$env:D3_VIDEO_HEAD = (Resolve-Path .\scripts\video_head_v3.json).Path
.venv\Scripts\python.exe scripts\infer_local_video.py sample.mp4
Remove-Item Env:D3_VIDEO_HEAD
```

训练脚本读取本机 FakeParts 子集。目录 `paired` 和 `propainter` 按 `ID-real.mp4`、`ID-edited.mp4` 配对。目录 `fullvideo` 使用 `tenk_youtube-`、`wan21-`、`veo2-` 前缀。目录 `holdout` 使用 `tenk_youtube-`、`hunyuanvideo-`、`verified-cogvideox-` 前缀。按源 ID 或各前缀内的文件名升序，取前 12 对、前 6 条实拍及两组各前 3 条生成片拟合。其余文件留作验证。复训命令如下。

```powershell
.venv\Scripts\python.exe scripts\train_video_head.py local_models/d3 --output local_models/d3/retrained.json
```

## 阈值与校准（早期无上下文音频基线）

音频以队内 3 组真实／编辑配对的局部 WAV 做探索评估（每段最长 4 秒）。判定规则为分数大于等于阈值时标记可疑。扫过阈值，分别计算真实样本误报率与编辑样本漏报率。两率相等处即样本内 EER。

| 正类定义 | 真实 / 正类 | 示例阈值 | 样本内 EER |
| --- | ---: | ---: | ---: |
| 只统计声音克隆，原声仅取对应配对 | 2 / 2 | 约 0.02937 | 0% |
| 将变调也计为编辑 | 3 / 3 | 0.001 | 33.3% |

变调样本的分数约为 0.000459，低于其对应原声约 0.000491。表中阈值由同一小批样本选出，仅用于说明模型对不同编辑方式的响应，无法估计泛化性能。正式阈值要按原始录音或说话人分组划分验证集与测试集，使用与实际部署一致的 6 秒分窗。验证集选择阈值，独立测试集报告误报率、漏报率和 EER。半合成音频的窗口标签按编辑时间标注，跨编辑边界的窗口单独统计。

完整原声录音中的一个尾窗（54.00–58.91 秒）实测为 0.83477，远高于上述短片段示例阈值。接口保留各窗得分，短片段阈值不用于标记整条录音。

另用当前接口的 6 秒分窗重跑完整素材。负类取未编辑录音的各窗，正类取完全落在编辑段的窗口，另有 2 个跨边界的窗口未纳入计算。

| 正类定义 | 真实窗口 / 正类窗口 | 样本内 EER |
| --- | ---: | ---: |
| 仅克隆及对应原声 | 48 / 1 | 0% |
| 克隆与变调及对应原声 | 61 / 4 | 50% |

第二行 EER 由相邻阈值的误报率／漏报率线性插值得到。约 0.00131422 的实际阈值对应 50.8% 误报率和 50% 漏报率。第一行只有 1 个正类窗口，且同源窗口相关，因此两行均为探索结果。

视频已进行小样本排序评估，尚未确定真假阈值。后续按源视频分组切分，在验证集根据目标误报率选择阈值，在独立测试集报告误报率和漏报率。视频级和窗口级阈值应分别评估，尤其是长视频取最低分时更容易出现极端值。

## 视频评分改进与验证（2026-12-13）

旧版把所有子片段补齐到 16 帧后计算差分，再取全片最低分。如果最后只剩 1 帧，重复画面可能把整片分数拉到 0。新版对真实采样位置计算原有 D3 分数，同时从 XCLIP 第 3 层和第 12 层提取图像块向量，去除分类标记并按向量长度归一化。逐帧计算同一位置的欧氏距离，对所有图像块取平均，再对相邻距离的差取样本标准差。将两层的统计量各加 0.000001 后相除，浅层除以深层，限制在 0.5 到 2 之间，用作原有 D3 分数的乘数。

样本来自 [FakeParts](https://github.com/hi-paris/FakeParts)。局部编辑按源视频 ID 排序，前 12 组用于选择方案，后 12 组用于验证。整段生成对照中，TenK、Wan 2.1、Veo 2 各自按文件名排序后前半用于选择方案，后半用于验证。另取未参与方案选择的 HunyuanVideo、CogVideoX 和另一批 TenK，按文件哈希去重。表中 AUC 衡量随机抽一条真实视频和一条编辑或生成视频时，真实视频的得分排在前面的比例，平分计一半。

| 验证内容 | 样本 | 旧版 | 新版 |
| --- | --- | ---: | ---: |
| DiffuEraser 同源配对排序正确数 | 12 组 | 8 | 10 |
| DiffuEraser 跨视频 AUC | 12 真、12 编辑 | 0.611 | 0.646 |
| Wan 2.1 与 Veo 2 全片 AUC | 6 真、6 生成 | 0.417 | 0.694 |
| HunyuanVideo 与 CogVideoX 全片 AUC | 12 真、11 生成 | 1.000 | 0.947 |
| 同一批视频统一取前 4 秒的 AUC | 12 真、11 生成 | 0.962 | 0.970 |

最后一组中有 4 条 HunyuanVideo 视频各抽出 33 帧，旧版都给出了 0 分。固定时长对照能排除单帧补齐的影响。不同来源的帧率、压缩和内容仍可能影响结果。Veo 2 单独对照只有 3 条生成视频，新版 AUC 为 0.444。当前数据不足以推断通用准确率。静态片段、短时局部编辑和跨来源泛化仍需关注。

在已配置视频推理环境的项目根目录，以下命令分别比较同源配对视频和等长片段。每行样本输出的两个分数依次为旧版、新版。配对目录使用 `ID-real.mp4` 和 `ID-edited.mp4` 文件名。

```powershell
.venv/Scripts/python.exe scripts/evaluate_video.py local_models/d3/paired --paired
.venv/Scripts/python.exe scripts/evaluate_video.py local_models/d3/holdout --real 'tenk*.mp4' --fake 'hunyuan*.mp4' 'verified-cogvideox*.mp4' --first-four-seconds
```

第一条命令评估配对目录中所有源视频，复核表中后 12 组时只选相应 ID。第二条命令去掉 `--first-four-seconds` 可评估全片。

错误响应为 `{"detail":{"code":"..."}}`。400 表示文件为空，401 表示鉴权失败，404 表示不支持该模态，413 表示文件超限，415 表示请求内容类型不匹配，503 表示推理命令或鉴权配置不可用，502 表示模型执行失败，504 表示推理超过 180 秒。

服务通过两个 JSON 数组环境变量指定推理命令 `LOCAL_INFERENCE_AUDIO_COMMAND` 与 `LOCAL_INFERENCE_VIDEO_COMMAND`。每个数组包含 Python 可执行文件与相应脚本路径，服务负责追加本地媒体路径。使用项目后端环境启动网关。

```powershell
$env:LOCAL_INFERENCE_TOKEN = [guid]::NewGuid().ToString("N")
$audioPython = (Resolve-Path .\local_models\antideepfake\env\Scripts\python.exe).Path
$videoPython = (Get-Command python.exe).Source
$audioScript = (Resolve-Path .\scripts\infer_local_audio.py).Path
$videoScript = (Resolve-Path .\scripts\infer_local_video.py).Path
$env:LOCAL_INFERENCE_AUDIO_COMMAND = ConvertTo-Json -InputObject @($audioPython, $audioScript) -Compress
$env:LOCAL_INFERENCE_VIDEO_COMMAND = ConvertTo-Json -InputObject @($videoPython, $videoScript) -Compress
.venv\Scripts\python.exe -m uvicorn scripts.local_inference_api:app --host 127.0.0.1 --port 8011
```

## 本机验证记录

### 模型对照

使用官方 [AASIST](https://github.com/clovaai/aasist) 权重在 CPU 上评估了同一批 3 组队内短 WAV。AASIST 按原实现将音频重复或截断到 64,600 个采样点，取真人 logit 的负值用于按可疑程度排序。AntiDeepfake Small 使用原有预处理。结果为同批样本内的描述性 EER。

| 正类定义 | AntiDeepfake Small | AASIST |
| --- | ---: | ---: |
| 只算克隆及其对应原声，2 组 | 0% | 50% |
| 克隆与变调及其对应原声，3 组 | 33.3% | 66.7% |

复查 AntiDeepfake Small 高分原声时，48–54 秒得分约 0.00033，54–58.91 秒得分约 0.835。将异常窗拆成 54–56、56–58、58–58.91 秒，得分分别约 0.833、0.883、0.833。前后窗口中振幅小于 0.001 的采样点约占 6.8% 和 6.9%，单凭这个指标不足以把高分归因于静音。窗口提前到 53 秒后分数变为约 0.332，说明切窗边界也会影响结果。这批数据支持保留 AntiDeepfake Small 作为当前基线。

视频用 [FakeParts](https://github.com/hi-paris/FakeParts) 的 DiffuEraser 清单选取前 3 组可下载的源视频与编辑视频。清单按文件名关联源视频，编辑掩码未经确认。两条推理路径共用同一模型、抽帧和分窗聚合，只改变是否执行上游中心裁剪。表中为全片最低原始分，编辑样本得分低于对应源视频时算排序正确。

| 样本 ID | 中心裁剪，源 / 编辑 | 全画面，源 / 编辑 |
| --- | ---: | ---: |
| `003234408d` | 5.083 / 5.502 | 4.804 / 5.716 |
| `005a527edd` | 7.492 / 7.156 | 7.066 / 7.607 |
| `0065b171f9` | 8.531 / 5.364 | 9.873 / 5.540 |
| 排序正确 | 2 / 3 | 1 / 3 |

另用一段合成测试图案做边缘扰动测试。在左侧裁剪范围内添加白块后，中心裁剪的原始分从 2.159 变为 2.374，全画面的分数从 1.050 变为 0.938。该测试用来确认预处理会改变分数响应。现有公开样本的小规模配对结果支持暂时保留中心裁剪，继续扩充局部编辑和整段生成样本后再决定是否引入全画面分支。

### 运行记录

两个接口均在端口 8011 返回了真实分数。测试启用了 `HF_HUB_OFFLINE=1`，使用已下载的权重。另用无令牌请求验证了 401。

| 模型 | 样例 | 原始分数 | 脚本耗时 |
| --- | --- | --- | --- |
| AntiDeepfake Small | Windows SAPI 合成的短英语语音 | 0.9999847412 | 1,326 ms |
| D3 / XCLIP-16 | FFmpeg 生成的 2 秒测试图案 | 1.0846711397 | 5,589 ms |

脚本耗时包含加载模型与预处理，但不含 Python 进程启动和 HTTP 往返。D3 报告的 PyTorch 峰值分配显存为 721.7 MiB。两份样例用于验证运行链路，检测准确率需另外评测。

- 音频环境为 Python 3.10.22、PyTorch/torchaudio 2.8.0 CPU，使用 Fairseq v0.12.2 源码推理，提交 `4a388e64cd646ed7d7ad8de8fae55df2b8eea91d`。音频权重 SHA-256 为 `828ee456122f86d5d631cb7895a10e5c62c78a4fcb8a8b1c42cb5838a9abcfe0`。
- 视频环境为 Python 3.13.11、PyTorch 2.8.0+cu128，显卡 RTX 5060 Laptop。D3 提交为 `c798fbc57fe0c4198d63a73732c2c0f9e4b4816c`，XCLIP 权重缓存修订为 `d6184e3fd8780d04c85d0f1eabe5f94bf44d98f6`。
