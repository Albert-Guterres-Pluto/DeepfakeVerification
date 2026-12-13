# 音视频深度伪造检测模型

## 音频 · Wav2Vec2-Small-AntiDeepfake

Wav2Vec2-Small-AntiDeepfake 是日本国立信息学研究所（NII）Yamagishi Lab 发布的语音深度伪造检测模型，约有 9500 万个参数。它以 Wav2Vec 2.0 Base 为基础，使用真实和生成语音进行后训练，任务是区分真人语音与合成语音。发布方的训练数据包含中文、英文等语言的样本。 [官方模型卡](https://huggingface.co/nii-yamagishilab/wav2vec-small-anti-deepfake)

**模型怎样工作。** 输入为 16 kHz 单声道语音波形。Wav2Vec 2.0 编码器从波形提取随时间变化的特征，时间平均池化将这些特征汇总为一个向量，全连接层再给出「合成」和「真实」两个类别的分数。项目读取经过 softmax 的合成类别分数，范围为 0 到 1，分数越高表示模型越倾向于合成类。该分数在本项目中仍需校准。 [官方模型结构与推理示例](https://huggingface.co/nii-yamagishilab/wav2vec-small-anti-deepfake#architecture)

**项目改进。** 语音模型为每个 6 秒窗口额外读取前后各最多 1 秒，让切分处的语音有更完整的上下文。相邻窗口的得分可能受同一段声音影响。

**适用场景。** 可用于对语音克隆、语音合成等场景进行初筛。本项目的小样本测试里，变调片段和部分真人录音没有按预期排序。

## 视频 · D3（XCLIP-B/16）

D3 全称为 Detection by Difference of Differences，由 Zheng 等人在 ICCV 2025 提出，用于检测 AI 生成视频。我们使用预训练的 XCLIP-B/16 视觉编码器提取画面特征，D3 直接在这些特征上计算统计量，无需另外训练真假分类器。 [D3 原论文](https://openaccess.thecvf.com/content/ICCV2025/html/Zheng_D3_Training-Free_AI-Generated_Video_Detection_Using_Second-Order_Features_ICCV_2025_paper.html)

**算法怎样工作。** 先把每帧画面表示为一个特征向量，再计算相邻两帧特征的欧氏距离，衡量相邻画面变化的幅度。接着对连续两个距离做差，得到二阶差分，最后取这些二阶差分的标准差作为原始分。分数衡量的是「画面变化幅度本身有多不稳定」。在原论文的实验中，AI 生成视频的这一统计量往往比真实视频低，因此本项目将较低的 D3 分数视为更值得复核。 [D3 原论文与实现](https://github.com/Zig-HS/D3)

**项目改进。** 我们保留预训练的 XCLIP 权重，在原有整帧评分之外，加入图像块的时序变化。浅层特征侧重局部纹理，深层特征包含更多画面内容信息。新版用两层变化强度的比值调整整帧分数，每 6 秒取子片段分数的中位数，减少单个异常低分的影响。这个评分方法由本项目实现，尚未训练新的编码器权重。

**适用场景。** D3 分析画面的时序特征，可以用于含人物和非人物的画面。静止画面也可能出现低分，短暂的局部编辑可能被窗口中位数掩盖。当前分数用于安排复核顺序。

两种模型在项目里分别运行，目前使用原始分辅助人工复核。项目如何分窗和汇总分数，详见 [接口与评估记录](local-inference-api.md)。
