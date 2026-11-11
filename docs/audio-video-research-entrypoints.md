# 音频与通用视频：调研方向及入口

核对日期：2026-11-11。本文是当前调研入口，优先于历史选型笔记中的人脸优先建议。已查阅官方论文、仓库、模型卡及部分源码；尚未安装运行、下载完整权重或独立复现实验。候选优先级为工程判断，正式模型与产品范围仍需团队确认。

## 一、建议确定的研究路线

采用预训练表征或已有检测模型，音频和全帧视频分别评测，再判断是否值得融合。初期不从零训练大模型，也不把人脸是否存在作为视频检测前提。

视频重点：文生视频、图生视频及真实拍摄内容之间的区分；包含非人物画面。局部编辑检测、定位、传统剪辑取证另作能力，不因模型接受 MP4 就自动宣称覆盖。

音频分开考察：语音（合成、克隆、转换）、音乐、环境音。优先形成语音与视频可验证的候选，同时保留音乐/环境音路线，暂不将语音模型当成全音频检测器。此优先顺序是建议，不代表已批准新增功能。

## 二、音频：首选、备选与扩展

### A. 语音优先：NII AntiDeepfake Small

- [论文：Post-training for Deepfake Speech Detection](https://arxiv.org/abs/2506.21090)
- [官方代码与评测流程](https://github.com/nii-yamagishilab/AntiDeepfake)
- [Small 权重、环境及推理示例](https://huggingface.co/nii-yamagishilab/wav2vec-small-anti-deepfake)
- [Small 文件下载页](https://huggingface.co/nii-yamagishilab/wav2vec-small-anti-deepfake/tree/main)
- [较大对照：XLS-R-2B](https://huggingface.co/nii-yamagishilab/xls-r-2b-anti-deepfake)
- [权重许可](https://github.com/nii-yamagishilab/AntiDeepfake/blob/main/LICENSE-CHECKPOINT)

路线：语音预训练表征加真假分类器；模型卡给出 16 kHz 输入和推理示例，训练数据包含中文。权重为 CC BY-NC-SA 4.0，与代码许可分开。Small 有现实数据评测但仍有明显错误；较大模型并非无误且占用更高。

进入方法：先读 Small 模型卡的 Key Features、Inference、Performance Metrics、Training Set。比较默认模型与目标数据微调结果时分开记录。公开示例中的 fairseq 及旧环境需适配验证，不照抄到公共环境。先核对类别方向与预处理，再讨论分数阈值和融合。

### B. 音频对照与多类型入口：DeepFense

- [框架、预训练模型下载说明及 simple.infer.py](https://github.com/Yaselley/deepfense-framework)
- [官方模型与数据资产](https://huggingface.co/DeepFense)
- [经典对照 AASIST/AASIST-L](https://github.com/clovaai/aasist)

DeepFense 是可组合前端/分类器的框架，不是一个统一权重。应从具体 checkpoint 反查训练数据、配置和许可。默认分支偏整段检测，局部检测另有分支；不能把框架覆盖能力当作任一权重都具备的能力。选择一个来源清楚的对照即可，不必批量试全部模型。

### C. 音乐扩展：FST

- [官方代码、分阶段权重链接、单文件推理](https://github.com/Mippia/FST-AI-music-detection)

面向 AI 生成音乐，含分段与整曲信息融合；README 提供 Stage-1/Stage-2 下载及 `inference.py --audio` 入口，声明 GPL 许可。需继续核对具体许可证版本、权重与依赖的单独条件、实际下载和新音乐生成器表现。先作为音乐专用候选，不等同于语音或环境音检测器。

### D. 环境音扩展：FakeSound

- [论文：FakeSound: Deepfake General Audio Detection](https://arxiv.org/abs/2406.08052)
- [官方样例展示](https://fakesounddata.github.io/)

研究一般声音的局部生成篡改与定位。本次确认到论文和演示，尚未确认可直接使用的完整官方检测权重；列为补充研究而非即插即用方案。演示中辨别真假只用于理解任务，不构成评测。

## 三、通用视频：优先 D3，对照 STALL

### A. D3（ICCV 2025）

- [论文](https://arxiv.org/abs/2508.00701)
- [官方代码、预处理和评测说明](https://github.com/Zig-HS/D3)
- [模型实现](https://github.com/Zig-HS/D3/blob/main/models/D3_model.py)
- [评测入口](https://github.com/Zig-HS/D3/blob/main/eval.py)
- [基础权重 XCLIP-B/16](https://huggingface.co/microsoft/xclip-base-patch16)
- [基础权重文件页](https://huggingface.co/microsoft/xclip-base-patch16/tree/main)

从连续帧表征变化构造二阶统计量，无需额外训练真假分类器。源码的 XCLIP-16 路径加载上述预训练视觉编码器；无需寻找一个未公开的“D3 分类权重”。基础 XCLIP 单独运行不是伪造检测器，必须配套 D3 计算过程。

已查代码：评测要求 real/fake CSV 和预处理帧，使用 `.cuda()`；README 所称 inference 主要是数据集评测，不是成品 API。依赖固定 torch 2.8.0、transformers 4.57.0 等，仍需核对当前 GPU 构建兼容性。下一步应验证一段视频如何变为分数，查清分数方向；统计分数不是校准后的伪造概率。代码及基础模型页标示 MIT，各项依赖另查。

### B. STALL（CVPR 2026）

- [论文](https://arxiv.org/abs/2603.15026)
- [官方项目与使用说明](https://github.com/OmerBenHayun/STALL)
- [项目页](https://omerbenhayun.github.io/stall-video/)
- [DINOv3 官方代码](https://github.com/facebookresearch/dinov3)
- [README 指定的 DINOv3 权重入口](https://ai.meta.com/resources/models-and-libraries/dinov3-downloads/)
- [校准参数目录](https://github.com/OmerBenHayun/STALL/tree/main/precomputed)
- [ComGenVid 评测入口](https://huggingface.co/datasets/OmerXYZ/comgenvid)

与真实视频参考分布比较空间/时间统计，提供校准参数，输出越高越偏真实。无需伪造标签训练不代表无需校准数据或基础模型权重。仓库 CC BY-NC 4.0，DINOv3 权重另有条件。

工程差异：Mode 1 用预计算特征，可以检查评分流程；它不证明新视频推理已打通。Mode 2 读取本地原视频，但与论文固定窗口采样不同；严格复现需按 Mode 3 的索引/缓存及采样协议。先以短视频验证资源占用，不能把预计算特征吞吐当端到端速度。

### C. UNITE：概念匹配，但暂缓工程选用

- [论文](https://arxiv.org/abs/2412.12278)
- [作者项目仓库](https://github.com/Rohit-Kundu/UNITE)

覆盖全帧与多类篡改的研究目标值得参考，当前查到的作者仓库主要是项目网站，未确认可直接复现的完整官方检测代码、权重。第三方不完整复现不当作作者权重替代。GenD/SBI 仅保留为人脸专用补充，不作为通用主线。

## 四、数据与评测入口

- [Deepfake-Eval-2024 官方项目](https://github.com/nuriachandra/Deepfake-Eval-2024)：真实传播音视频；先读标签含义和访问条件，不能假定通用视频生成标签与其所有标签一致。
- [GenVideo 官方关联数据入口](https://modelscope.cn/datasets/cccnju/Gen-Video)：文生/图生视频候选评测数据。按来源和版本划分，不以名称中的 Sora 推断为最新版本。
- [ComGenVid](https://huggingface.co/datasets/OmerXYZ/comgenvid)：STALL 官方支持的评测入口，注意预计算特征与原视频的区分。
- 中文语音：先查看 NII 训练列表再选择评测数据；已用于预训练的数据不作为“全新域外”证据。补充来源明确、授权使用的新生成素材及真实语音。

## 五、团队可采用的验证顺序

1. **先读而不改应用**：分别核对 AntiDeepfake Small、D3 的 README、许可、预处理与输出；登记可获取的权重和明确缺口。
2. **独立环境短样例运行**：固定版本和权重哈希。先检查可重复性、格式错误与不适用输入，不使用模拟分数证明能力。
3. **冻结协议再比较**：按原始素材/说话人分组划分验证与测试，同一文件的压缩版不得跨集合；阈值只在验证集选。视频按生成器、内容、压缩条件分组；音频按语言、生成器及类型分组。
4. **效果与代价一起记录**：AUROC、误报/漏报、无结果比例、实际耗时与峰值显存。小样例能跑只证明可运行，不能证明高准确率。
5. **之后再研究融合**：两路先各自成立；缺音轨、音乐输入或无人脸都应按能力范围记录，不能默认真实。双分支组合不自动构成有创新证据的联合模型。

## 六、供讨论的收敛建议

第一组试验：AntiDeepfake Small（语音）＋D3（全帧视频）；第二组对照：一个确定权重的音频基线＋STALL。音乐 FST、环境音 FakeSound 为扩展调查，不静默宣称已覆盖。若团队要求第一版全类型音频，需给这些分支独立的数据、评测和进度预算。

这是确定调研方向与试验优先级，不是宣布模型已经可用。尚未验证完整权重下载、8 GB 显存适配、中文近期素材表现、单文件服务化或 ModelArts 兼容性；不据此承诺部署规格或最终准确率。
