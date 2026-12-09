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

把文件名替换为实际路径。两次请求均应返回 HTTP 200 和对应模态的 JSON。测试可记录原始分数与耗时。视频目前只分析开头 2 秒画面。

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

成功返回 HTTP 200 和 JSON，包含 `modality`、`model_id`、`score`、`score_description`、`elapsed_ms`。视频另返回 `peak_gpu_allocated_mib`。音频分数越高越偏伪造，D3 原始分数越高越偏真实。原始分数是模型输出，阈值留待验证集确定。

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

两个接口均在端口 8011 返回了真实分数。测试启用了 `HF_HUB_OFFLINE=1`，使用已下载的权重。另用无令牌请求验证了 401。

| 模型 | 样例 | 原始分数 | 脚本耗时 |
| --- | --- | --- | --- |
| AntiDeepfake Small | Windows SAPI 合成的短英语语音 | 0.9999847412 | 1,326 ms |
| D3 / XCLIP-16 | FFmpeg 生成的 2 秒测试图案 | 1.0846711397 | 5,589 ms |

脚本耗时包含加载模型与预处理，但不含 Python 进程启动和 HTTP 往返。D3 报告的 PyTorch 峰值分配显存为 721.7 MiB。两份样例用于验证运行链路，检测准确率需另外评测。

- 音频环境为 Python 3.10.22、PyTorch/torchaudio 2.8.0 CPU，使用 Fairseq v0.12.2 源码推理，提交 `4a388e64cd646ed7d7ad8de8fae55df2b8eea91d`。音频权重 SHA-256 为 `828ee456122f86d5d631cb7895a10e5c62c78a4fcb8a8b1c42cb5838a9abcfe0`。
- 视频环境为 Python 3.13.11、PyTorch 2.8.0+cu128，显卡 RTX 5060 Laptop。D3 提交为 `c798fbc57fe0c4198d63a73732c2c0f9e4b4816c`，XCLIP 权重缓存修订为 `d6184e3fd8780d04c85d0f1eabe5f94bf44d98f6`。本地单文件入口取前 2 秒，以 8 fps 抽帧，再复用 D3 仓库的帧预处理与取分逻辑。
