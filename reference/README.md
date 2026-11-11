# 第一周参考资料

下载日期：2026-10-22。供团队学习研究；原论文、代码和网页的权利及许可证归原作者所有。

## 论文阅读顺序

**优先读中文：**已新增三篇正式中文综述，见 [中文阅读指南](papers/Chinese/阅读指南.md)。适合当前入门阶段，英文论文保留作后续参考。

1. [FaceForensics++（2019）](papers/01_FaceForensicsPlusPlus_2019.pdf)：先看伪造示例、数据构建、检测流程及压缩实验，暂跳过网络结构细节。
2. [Audio Deepfake Detection: A Survey（2023）](papers/02_Audio_Deepfake_Detection_Survey_2023.pdf)：选读语音合成与声音转换、音频特征、评估与泛化挑战。结合信号分析课程理解波形、频谱和时频表示。
3. [FakeAVCeleb（2021）](papers/03_FakeAVCeleb_2021.pdf)：重点理解真/假音频与真/假视频的四种组合、数据构建及基线实验。
4. [AASIST（2022，选读）](papers/04_AASIST_2022.pdf)：只读摘要、架构图和结论，图注意力与公式留待以后。

这些是基础阅读材料，不代表当前最先进的检测方法。第一周不要求复现或推导公式。

## 开源工具

- [AASIST 源码压缩包](tools/source/AASIST.zip)，作者仓库：https://github.com/clovaai/aasist
- [DeepfakeBench 源码压缩包](tools/source/DeepfakeBench.zip)，项目仓库：https://github.com/SCLBD/DeepfakeBench

压缩包已经检查 ZIP 完整性。下载不等于安装：尚未配置运行环境、下载外部数据和额外模型权重，也未验证推理效果。请先阅读各自 README 与许可证。

## 在线服务与官方入口

下列工具是在线服务或安装入口，不能通过保存网页变成本地检测器。`tools/pages/` 保存了下载时服务器返回的 HTML；脚本、图片等外部资源未打包，动态页面及登录功能需要联网访问原站。

| 工具 | 官方入口 | 探索重点 |
| --- | --- | --- |
| Resemble Detect | https://app.resemble.ai/ | 账号与检测交互 |
| Resemble 检测文档 | https://docs.resemble.ai/detect | 输入要求、接口与结果字段 |
| Reality Defender | https://www.realitydefender.com/platform/technology | 音视频检测产品流程与证据展示 |
| Reality Defender 操作示例 | https://www.realitydefender.com/insights/how-to-detect-deepfakes-with-reality-defenders-web-application | 网页提交与报告示例 |
| Hive Demo | https://thehive.ai/demos/ai-generated-content-detection | 当前支持的输入与结果展示 |
| CodeArts 下载 | https://codearts.huaweicloud.com/download.html | 开发工具安装；未重复下载安装程序 |
| 华为云 Skills | https://skills.huaweicloud.com/ | 技能发现与云资源操作 |

商业服务的未公开原理应记为“未披露”，不凭宣传推断准确率。体验时记录样例来源、真假标签、输出、耗时和使用限制。

## 下载记录

`manifest.json` 记录各文件的来源、下载状态、字节数和 SHA-256。`download_references.py` 是本次下载脚本。

本文件夹仅保存在本地，未提交或推送到 GitHub。
