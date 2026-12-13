/* 前端数据。结构严格对齐 A 提供的返回（mock (2).txt）。
   接口通了以后把 CASES 换成 fetch 结果即可，页面代码不用动。

   注意：CASE_MAIN 是 A 给的原始样例，逐字照搬，没有改动任何数值。
   另外两份是前端按同一结构派生的对照样本（语音克隆 / 真实通话），
   只为演示对比，等 A 补真实样例后替换。 */

window.STAGE_NAMES = {
  UPLOAD: "安全上传",
  DEMUX: "媒体解封装",
  INFER: "多模态推理",
  FUSION: "证据融合",
  SIGN: "报告签发"
};

/* 三级的大白话。英文是品牌，中文是给普通人看的。
   放在级别标题下面一行，老人一眼就知道该干什么。 */
window.LEVEL_HINT = {
  DANGER: "建议立即挂断，用你保存的号码回拨本人核实",
  CAUTION: "有明显疑点，先别转账，换个渠道确认一下",
  SAFE: "没发现明显破绽，但涉及转账仍要回拨核实",
  "未判定": "改用深度取证，才能给出结论"
};

window.CASE_MAIN = {
  id: "JW-20261129-C943",
  caseNo: "JW-20261129-C943",
  createdAt: "2026-11-29T09:02:14.829Z",
  completedAt: "2026-11-29T09:02:16.881Z",
  processingMs: 2052,
  mode: "deep",
  sampleId: "face-swap",
  isDemo: true,
  file: {
    name: "ceo_interview_clip_04.mp4",
    size: 92741632,
    type: "video/mp4",
    kind: "video",
    duration: 42.6,
    durationLabel: "00:42",
    width: 1920,
    height: 1080,
    resolution: "1920 × 1080",
    sizeLabel: "88.4 MB",
    sha256: "26bd4d8948de609495d1a2196406f42306bc2f6bb23fbbe47df6ba387d5928ab"
  },
  verdict: "forged",
  verdictLabel: "高度疑似伪造",
  verdictShort: "伪造",
  level: "DANGER",
  tone: "danger",
  risk: "高风险",
  score: 0.924,
  confidence: 0.924,
  fakeProbability: 92.4,
  confidencePercent: 92.4,
  summary: "视觉模态检测到下颌融合边界周期性抖动，口型与语音存在稳定相位偏移；帧间光流在 2 个区间内出现断裂。综合判定为高度疑似 AI 换脸伪造。",
  segments: [
    { id: "S1", start: 6.8, end: 13.6, score: 0.86, label: "面部融合边界抖动", color: "danger" },
    { id: "S2", start: 26, end: 32.8, score: 0.895, label: "口型与语音不同步", color: "danger" }
  ],
  segmentCount: 2,
  timeline: [
    { t: 0, value: 0.329 }, { t: 0.6, value: 0.323 }, { t: 1.1, value: 0.454 }, { t: 1.7, value: 0.371 },
    { t: 2.3, value: 0.325 }, { t: 2.8, value: 0.396 }, { t: 3.4, value: 0.327 }, { t: 4, value: 0.362 },
    { t: 4.5, value: 0.375 }, { t: 5.1, value: 0.412 }, { t: 5.7, value: 0.383 }, { t: 6.2, value: 0.361 },
    { t: 6.8, value: 0.831 }, { t: 7.4, value: 0.839 }, { t: 8, value: 0.869 }, { t: 8.5, value: 0.874 },
    { t: 9.1, value: 0.894 }, { t: 9.7, value: 0.909 }, { t: 10.2, value: 0.898 }, { t: 10.8, value: 0.899 },
    { t: 11.4, value: 0.903 }, { t: 11.9, value: 0.891 }, { t: 12.5, value: 0.921 }, { t: 13.1, value: 0.848 },
    { t: 13.6, value: 0.883 }, { t: 14.2, value: 0.359 }, { t: 14.8, value: 0.366 }, { t: 15.3, value: 0.456 },
    { t: 15.9, value: 0.393 }, { t: 16.5, value: 0.398 }, { t: 17, value: 0.343 }, { t: 17.6, value: 0.313 },
    { t: 18.2, value: 0.355 }, { t: 18.7, value: 0.33 }, { t: 19.3, value: 0.371 }, { t: 19.9, value: 0.321 },
    { t: 20.4, value: 0.385 }, { t: 21, value: 0.322 }, { t: 21.6, value: 0.342 }, { t: 22.2, value: 0.381 },
    { t: 22.7, value: 0.413 }, { t: 23.3, value: 0.374 }, { t: 23.9, value: 0.4 }, { t: 24.4, value: 0.325 },
    { t: 25, value: 0.361 }, { t: 25.6, value: 0.364 }, { t: 26.1, value: 0.84 }, { t: 26.7, value: 0.841 },
    { t: 27.3, value: 0.862 }, { t: 27.8, value: 0.954 }, { t: 28.4, value: 0.898 }, { t: 29, value: 0.894 },
    { t: 29.5, value: 0.904 }, { t: 30.1, value: 0.873 }, { t: 30.7, value: 0.868 }, { t: 31.2, value: 0.88 },
    { t: 31.8, value: 0.854 }, { t: 32.4, value: 0.837 }, { t: 32.9, value: 0.325 }, { t: 33.5, value: 0.313 },
    { t: 34.1, value: 0.354 }, { t: 34.6, value: 0.351 }, { t: 35.2, value: 0.322 }, { t: 35.8, value: 0.334 },
    { t: 36.4, value: 0.352 }, { t: 36.9, value: 0.357 }, { t: 37.5, value: 0.338 }, { t: 38.1, value: 0.317 },
    { t: 38.6, value: 0.349 }, { t: 39.2, value: 0.361 }, { t: 39.8, value: 0.329 }, { t: 40.3, value: 0.311 },
    { t: 40.9, value: 0.375 }, { t: 41.5, value: 0.39 }, { t: 42, value: 0.361 }, { t: 42.6, value: 0.341 }
  ],
  modalities: [
    { id: "visual", label: "视觉伪影", en: "VISUAL", score: 0.959, weight: 0.38, note: "面部边界 / 纹理异常", value: 96, status: "danger" },
    { id: "audio", label: "音频克隆", en: "AUDIO", score: 0.817, weight: 0.27, note: "频谱与韵律偏离", value: 82, status: "danger" },
    { id: "temporal", label: "时序一致性", en: "TEMPORAL", score: 0.926, weight: 0.23, note: "光流 / 音画同步异常", value: 93, status: "danger" },
    { id: "metadata", label: "元数据", en: "METADATA", score: 0.568, weight: 0.12, note: "存在重封装迹象", value: 57, status: "warn" }
  ],
  reasons: [
    {
      title: "面部边界融合异常",
      detail: "下颌线在关键区间出现 4.8Hz 的周期性抖动，边缘梯度方向与背景光照不一致；掩膜边界外侧存在 1–2px 的半透明过渡带，符合换脸融合伪影特征。",
      metric: "边界异常指数", value: 96, severity: "high", modality: "视觉"
    },
    {
      title: "口型与语音不同步",
      detail: "唇部闭合时刻较对应音素起点平均滞后 118ms，并在 26.4–32.9s 区间扩大至 214ms，超出自然语音的生理容差范围。",
      metric: "音画偏移", value: 89, severity: "high", modality: "时序"
    },
    {
      title: "帧间光流断裂",
      detail: "可疑区间内面部区域光流残差突增 3.7σ，而背景纹理保持静止。局部区域的独立位移不符合刚体或自然肌肉运动规律。",
      metric: "光流残差", value: 87, severity: "medium", modality: "时序"
    },
    {
      title: "音频高频细节衰减",
      detail: "8kHz 以上频段能量较同一说话人的参考分布低 6.2dB，呼吸间隔呈模板化重复，提示音轨可能经过生成或二次合成。",
      metric: "频谱自然度", value: 72, severity: "medium", modality: "音频"
    }
  ],
  checks: [
    { key: "容器 / 编码", value: "MP4 / H.264 High@L4.1", status: "pass" },
    { key: "视频流", value: "1920×1080 · 29.97 fps", status: "pass" },
    { key: "音频流", value: "AAC LC · 48 kHz · Stereo", status: "warn" },
    { key: "元数据一致性", value: "编码器与轨道时间戳存在 3 处冲突", status: "warn" },
    { key: "SHA-256", value: "26bd4d8948de609495d1a2196406f42306bc2f6bb23fbbe47df6ba387d5928ab", status: "pass", mono: true }
  ],
  evidence: {
    frames: [
      { index: 1240, time: 8.3, box: { x: 0.303, y: 0.147, w: 0.365, h: 0.488 }, heat: 0.68, label: "融合边界", kind: "danger" },
      { index: 1626, time: 20, box: { x: 0.298, y: 0.142, w: 0.369, h: 0.462 }, heat: 0.83, label: "光流断裂", kind: "danger" },
      { index: 2012, time: 32.5, box: { x: 0.301, y: 0.137, w: 0.363, h: 0.467 }, heat: 0.86, label: "融合边界", kind: "danger" }
    ],
    spectrogram: { hotStart: 0.3, hotEnd: 0.46, note: "7.6–11kHz 能量缺口" },
    notes: ["面部融合边界", "口型相位偏移", "帧间光流断裂"]
  },
  models: {
    vision: { id: "vision-forge", name: "VisionForge", version: "v3.2.1", task: "视觉伪造与换脸伪影" },
    audio: { id: "audio-shield", name: "AudioShield", version: "v2.4.0", task: "语音克隆与拼接检测" },
    fusion: { id: "chrono-fusion", name: "ChronoFusion", version: "v1.8.3", task: "时空证据融合决策" }
  },
  chain: {
    region: "cn-north-4",
    object: "obs://verispect-evidence/JW-20261129-C943/source",
    database: "RDS for MySQL · verispect",
    cache: "Redis · verdict:26bd4d8948",
    inference: "ModelArts · verispect-endpoint",
    signature: "7592db86ad227470b47e4013206810a4bed7d8fe",
    retention: "演示环境 24h / 生产环境 180d"
  },
  action: "建议立即下架或拦截该内容，并保全原始文件与鉴别报告；如涉及传播，请同步平台风控与法务流程。",
  feedback: null
};

/* ---------- 前端派生的对照样本（等 A 补真实样例后替换） ---------- */
window.CASE_AUDIO = (function () {
  var c = JSON.parse(JSON.stringify(window.CASE_MAIN));
  c.id = c.caseNo = "JW-20261129-A117";
  c.sampleId = "voice-clone";
  c.file = {
    name: "boss_voice_message_02.wav", size: 6185472, type: "audio/wav", kind: "audio",
    duration: 38.4, durationLabel: "00:38", width: 0, height: 0, resolution: "—",
    sizeLabel: "5.9 MB", sha256: "9f1c2ad4c77e0b3d5e8a61b0f4c2d7e93a5f8b1c6d0e2a4b7c9d3f5e8a1b0c4d"
  };
  c.verdict = "forged";
  c.verdictLabel = "存在可疑特征";
  c.verdictShort = "可疑";
  c.level = "CAUTION";
  c.tone = "warn";
  c.risk = "中风险";
  c.score = c.confidence = 0.617;
  c.fakeProbability = c.confidencePercent = 61.7;
  c.summary = "音频模态在 4kHz 以上检测到持续能量缺口，呼吸间隔呈模板化重复；但部分指标仍在自然波动范围内，未达到高度可疑。建议回拨核实后再判断。";
  c.segments = [
    { id: "S1", start: 9.2, end: 15.8, score: 0.79, label: "高频能量缺口", color: "danger" },
    { id: "S2", start: 24.5, end: 31.2, score: 0.74, label: "呼吸间隔模板化", color: "danger" }
  ];
  c.segmentCount = 2;
  c.timeline = c.timeline.map(function (p) {
    // 只保留音频特征：整体下移，但两个疑似区间仍然抬高
    var inSeg = (p.t >= 9.2 && p.t <= 15.8) || (p.t >= 24.5 && p.t <= 31.2);
    return { t: p.t, value: +(inSeg ? 0.62 + (p.value - 0.3) * 0.55 : 0.36 + (p.value - 0.33) * 0.3).toFixed(3) };
  });
  c.modalities = [
    { id: "visual", label: "视觉伪影", en: "VISUAL", score: 0, weight: 0, note: "无视频流输入", value: 0, status: "muted" },
    { id: "audio", label: "音频克隆", en: "AUDIO", score: 0.883, weight: 0.62, note: "频谱缺口 / 呼吸模板化", value: 88, status: "danger" },
    { id: "temporal", label: "时序一致性", en: "TEMPORAL", score: 0.742, weight: 0.28, note: "韵律起伏异常", value: 74, status: "danger" },
    { id: "metadata", label: "元数据", en: "METADATA", score: 0.602, weight: 0.10, note: "重采样痕迹", value: 60, status: "warn" }
  ];
  c.reasons = [
    { title: "音频高频细节衰减", detail: "8kHz 以上频段能量较参考分布低 6.4dB，且在三个区间重复出现相同衰减曲线，接近生成模型的固定指纹。", metric: "频谱自然度", value: 88, severity: "high", modality: "音频" },
    { title: "呼吸间隔模板化", detail: "换气间隔标准差 0.08s，明显低于真人通话的 0.3–0.6s；换气位置与语句结构调整高度同步。", metric: "韵律自然度", value: 74, severity: "medium", modality: "音频" },
    { title: "重采样痕迹", detail: "存在 44.1kHz → 48kHz 的二次重采样痕迹，与原始录音设备的采集链路不符。", metric: "采样一致性", value: 60, severity: "medium", modality: "元数据" }
  ];
  c.checks = [
    { key: "容器 / 编码", value: "WAV · PCM 16-bit", status: "pass" },
    { key: "音频流", value: "48 kHz · Mono · 286 kbps", status: "warn" },
    { key: "元数据一致性", value: "缺失设备指纹与录音时间", status: "warn" },
    { key: "SHA-256", value: c.file.sha256, status: "pass", mono: true }
  ];
  c.evidence = {
    frames: [],
    spectrogram: { hotStart: 0.24, hotEnd: 0.41, note: "8–12kHz 能量缺口" },
    notes: ["高频能量缺口", "呼吸间隔模板化", "二次重采样"]
  };
  c.action = "建议挂断后用已知号码回拨本人确认；不要仅凭此结果向对方转账或提供验证码。";
  c.chain = {
    region: c.chain.region,
    object: "obs://verispect-evidence/JW-20261129-A117/source",
    database: c.chain.database,
    cache: "Redis · verdict:9f1c2ad4c7",
    inference: c.chain.inference,
    signature: "0b3e5d7a91c4f2e68d0a1b3c5e7f9a2d4c6b8e0f",
    retention: c.chain.retention
  };
  return c;
})();

window.CASE_REAL = (function () {
  var c = JSON.parse(JSON.stringify(window.CASE_AUDIO));
  c.id = c.caseNo = "JW-20261129-R008";
  c.sampleId = "authentic";
  c.file = {
    name: "family_call_20261129.wav", size: 4418203, type: "audio/wav", kind: "audio",
    duration: 31.5, durationLabel: "00:31", width: 0, height: 0, resolution: "—",
    sizeLabel: "4.2 MB", sha256: "4c8e1f7a2b9d6c05e3a84f1d7b2c9e6a0f5d8c3b1a7e4f2d9c6b0a8e5f3d1c7b"
  };
  c.verdict = "authentic";
  c.verdictLabel = "未见明显伪造特征";
  c.verdictShort = "未见异常";
  c.level = "SAFE";
  c.tone = "safe";
  c.risk = "低风险";
  c.score = c.confidence = 0.107;
  c.fakeProbability = c.confidencePercent = 10.7;
  c.summary = "四个模态均未达到可疑阈值：频谱与真人分布一致，呼吸间隔自然，无重采样或重封装痕迹。仍建议通过回拨确认身份。";
  c.segments = [];
  c.segmentCount = 0;
  c.timeline = c.timeline.map(function (p) { return { t: p.t, value: +(0.16 + (p.value - 0.36) * 0.18).toFixed(3) }; });
  c.modalities = [
    { id: "visual", label: "视觉伪影", en: "VISUAL", score: 0, weight: 0, note: "无视频流输入", value: 0, status: "muted" },
    { id: "audio", label: "音频克隆", en: "AUDIO", score: 0.114, weight: 0.62, note: "频谱与韵律自然", value: 11, status: "safe" },
    { id: "temporal", label: "时序一致性", en: "TEMPORAL", score: 0.093, weight: 0.28, note: "呼吸与语速自然", value: 9, status: "safe" },
    { id: "metadata", label: "元数据", en: "METADATA", score: 0.152, weight: 0.10, note: "采集链路一致", value: 15, status: "safe" }
  ];
  c.reasons = [];
  c.checks = [
    { key: "容器 / 编码", value: "WAV · PCM 16-bit", status: "pass" },
    { key: "音频流", value: "48 kHz · Mono · 288 kbps", status: "pass" },
    { key: "元数据一致性", value: "设备指纹与录音时间完整", status: "pass" },
    { key: "SHA-256", value: c.file.sha256, status: "pass", mono: true }
  ];
  c.evidence = {
    frames: [],
    spectrogram: { hotStart: 0, hotEnd: 0, note: "未发现显著能量缺口" },
    notes: []
  };
  c.action = "未发现明显合成痕迹。但“未见异常”不等于可以放松警惕 —— 涉及转账仍应挂断后回拨核实。";
  c.chain = {
    region: c.chain.region,
    object: "obs://verispect-evidence/JW-20261129-R008/source",
    database: c.chain.database,
    cache: "Redis · verdict:4c8e1f7a2b",
    inference: c.chain.inference,
    signature: "e71a3c95b2d804f6a9c1e5b7d3f0248a6c0e2b84",
    retention: c.chain.retention
  };
  return c;
})();

window.CASES = { "face-swap": window.CASE_MAIN, "voice-clone": window.CASE_AUDIO, authentic: window.CASE_REAL };

/* 最近鉴别列表。第 2 周接接口后换成真实列表。
   三级命名统一为 DANGER / CAUTION / SAFE，与队名同源。 */
window.RECENT = [
  { caseNo: "JW-20261129-C943", file: "ceo_interview_clip_04.mp4", key: "face-swap", level: "DANGER", label: "高度疑似伪造", score: 92.4, mode: "音视频", at: "2026-11-29 17:02" },
  { caseNo: "JW-20261129-A117", file: "boss_voice_message_02.wav", key: "voice-clone", level: "CAUTION", label: "存在可疑特征", score: 61.7, mode: "音频", at: "2026-11-29 15:41" },
  { caseNo: "JW-20261129-R008", file: "family_call_20261129.wav", key: "authentic", level: "SAFE", label: "未见明显伪造特征", score: 10.7, mode: "音频", at: "2026-11-29 11:20" },
  { caseNo: "JW-20261128-C871", file: "video_call_20261128.mp4", key: "face-swap", level: "DANGER", label: "高度疑似伪造", score: 88.6, mode: "音视频", at: "2026-11-28 20:15" },
  { caseNo: "JW-20261128-A640", file: "voice_memo_20261128.wav", key: "voice-clone", level: "CAUTION", label: "存在可疑特征", score: 64.2, mode: "音频", at: "2026-11-28 09:47" }
];

/* 模型能力页：A 返回里带了三个模型的实际版本号。 */
window.MODELS = [
  { role: "视觉分支", name: "VisionForge", version: "v3.2.1", task: "视觉伪造与换脸伪影", weight: 0.38 },
  { role: "音频分支", name: "AudioShield", version: "v2.4.0", task: "语音克隆与拼接检测", weight: 0.27 },
  { role: "融合决策", name: "ChronoFusion", version: "v1.8.3", task: "时空证据融合决策", weight: 0.23 },
  { role: "元数据", name: "容器解析", version: "—", task: "封装与时间戳一致性", weight: 0.12 }
];

window.DATASETS = [
  { name: "ASVspoof 2019 LA", use: "语音合成 / 重放检测", modality: "音频", license: "学术研究使用", status: "计划使用" },
  { name: "FakeAVCeleb", use: "换脸 + 语音克隆联合场景", modality: "音视频", license: "学术研究使用", status: "计划使用" },
  { name: "DFDC（Meta 公开子集）", use: "视频换脸检测", modality: "视频", license: "CC BY-NC 4.0", status: "计划使用" },
  { name: "自建模拟通话片段", use: "通话场景拼接与压缩鲁棒性", modality: "音频", license: "自行合成", status: "计划中" }
];

/* 数值留空 = 尚未完成系统评测，页面显示「待测」。 */
window.METRICS = [
  { k: "EER（等错误率）", v: null, d: "伪造检测的标准指标，越低越好。比准确率诚实。" },
  { k: "AUC", v: null, d: "与阈值无关的区分能力，0.5 为随机。" },
  { k: "音频单模态 EER", v: null, d: "只跑 AudioShield 分支。" },
  { k: "视频单模态 EER", v: null, d: "只跑 VisionForge 分支。" },
  { k: "融合后 EER", v: null, d: "四路证据加权后的结果。" },
  { k: "平均单次耗时", v: null, d: "样例：2052 ms（五阶段合计）。" }
];

window.CLOUD = [
  { name: "ECS + Node BFF", use: "静态页面、/api 接口与编排", status: "plan" },
  { name: "RDS for MySQL", use: "报告、证据与判定留痕", status: "plan" },
  { name: "对象存储 OBS", use: "原始检材落盘与证据留存", status: "plan" },
  { name: "DCS Redis", use: "任务进度与健康检查", status: "plan" },
  { name: "ModelArts", use: "verispect-endpoint · 音视频推理", status: "plan" }
];

window.TREND = { ratio: 47.6, days: [32, 41, 38, 52, 61, 47, 55] };
