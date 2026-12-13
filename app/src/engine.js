'use strict';

/**
 * VeriSpect 鉴别引擎（演示实现）
 * ------------------------------------------------------------------
 * 该模块提供可复现的取证报告生成逻辑，用于打通端到端产品流程。
 * 生产环境应将 `infer()` 替换为 ModelArts 在线服务调用，并保留相同的
 * Report Schema，从而让 Web 端、RDS 与 Redis 层无需改动。
 */

const crypto = require('node:crypto');

const MODELS = {
  vision: { id: 'vision-forge', name: 'VisionForge', version: 'v3.2.1', task: '视觉伪造与换脸伪影' },
  audio: { id: 'audio-shield', name: 'AudioShield', version: 'v2.4.0', task: '语音克隆与拼接检测' },
  fusion: { id: 'chrono-fusion', name: 'ChronoFusion', version: 'v1.8.3', task: '时空证据融合决策' },
};

const SAMPLE_DEFS = {
  'face-swap': {
    id: 'face-swap',
    label: 'AI 换脸 · 访谈片段',
    name: 'ceo_interview_clip_04.mp4',
    size: 92741632,
    type: 'video/mp4',
    kind: 'video',
    duration: 42.6,
    width: 1920,
    height: 1080,
    score: 0.924,
    title: '高度疑似伪造',
    summary:
      '视觉模态检测到下颌融合边界周期性抖动，口型与语音存在稳定相位偏移；帧间光流在 2 个区间内出现断裂。综合判定为高度疑似 AI 换脸伪造。',
    segments: [
      { from: 0.16, to: 0.32, label: '面部融合边界抖动' },
      { from: 0.61, to: 0.77, label: '口型与语音不同步' },
    ],
    reasons: [
      {
        title: '面部边界融合异常',
        detail:
          '下颌线在关键区间出现 4.8Hz 的周期性抖动，边缘梯度方向与背景光照不一致；掩膜边界外侧存在 1–2px 的半透明过渡带，符合换脸融合伪影特征。',
        metric: '边界异常指数',
        value: 96,
        severity: 'high',
        modality: '视觉',
      },
      {
        title: '口型与语音不同步',
        detail:
          '唇部闭合时刻较对应音素起点平均滞后 118ms，并在 26.4–32.9s 区间扩大至 214ms，超出自然语音的生理容差范围。',
        metric: '音画偏移',
        value: 89,
        severity: 'high',
        modality: '时序',
      },
      {
        title: '帧间光流断裂',
        detail:
          '可疑区间内面部区域光流残差突增 3.7σ，而背景纹理保持静止。局部区域的独立位移不符合刚体或自然肌肉运动规律。',
        metric: '光流残差',
        value: 87,
        severity: 'medium',
        modality: '时序',
      },
      {
        title: '音频高频细节衰减',
        detail:
          '8kHz 以上频段能量较同一说话人的参考分布低 6.2dB，呼吸间隔呈模板化重复，提示音轨可能经过生成或二次合成。',
        metric: '频谱自然度',
        value: 72,
        severity: 'medium',
        modality: '音频',
      },
    ],
    segmentsEvidence: ['EDGE-0x3F', 'SYNC-118ms', 'FLOW-3.7σ'],
  },
  'voice-clone': {
    id: 'voice-clone',
    label: '语音克隆 · 客服录音',
    name: 'support_call_20261023.wav',
    size: 2202010,
    type: 'audio/wav',
    kind: 'audio',
    duration: 38.2,
    score: 0.887,
    title: '高度疑似伪造',
    summary:
      '音频在基频连续性、呼吸节律与高频细节三个维度同时偏离自然人声分布；声纹与目标说话人高度相似，但韵律生成痕迹明显，判定为疑似语音克隆。',
    segments: [
      { from: 0.28, to: 0.41, label: '基频轨迹不连续' },
      { from: 0.67, to: 0.82, label: '呼吸节律模板化' },
    ],
    reasons: [
      {
        title: '基频轨迹不连续',
        detail:
          '在 10.7s 与 13.1s 处检测到 F0 轨迹阶跃，相邻基频周期比偏离 1.8%，且共振峰过渡缺少自然协同发音特征。',
        metric: 'F0 连续性',
        value: 94,
        severity: 'high',
        modality: '音频',
      },
      {
        title: '呼吸节律模板化',
        detail:
          '静音段呼吸噪声的间隔方差仅为 0.07s²，显著低于自然人声参考区间；吸气频谱包络重复度达 91%。',
        metric: '呼吸自然度',
        value: 86,
        severity: 'high',
        modality: '音频',
      },
      {
        title: '高频生成伪影',
        detail:
          '7.6–11kHz 存在梳状能量缺口，且末段辅音的能量衰减斜率与神经网络声码器特征吻合。',
        metric: '高频伪影',
        value: 78,
        severity: 'medium',
        modality: '音频',
      },
    ],
  },
  'real-keynote': {
    id: 'real-keynote',
    label: '真实素材 · 发布会',
    name: 'keynote_opening_1080p.mp4',
    size: 148897792,
    type: 'video/mp4',
    kind: 'video',
    duration: 61.8,
    width: 1920,
    height: 1080,
    score: 0.078,
    title: '未发现伪造迹象',
    summary:
      '视觉、音频与时序模态均落在自然采集分布内：面部光照与背景一致，音画同步误差低于 23ms，未检出可解释的生成伪影。当前证据支持素材为真实采集。',
    segments: [],
    reasons: [
      {
        title: '光照与阴影一致',
        detail:
          '面部高光方向与现场主光源一致，鼻翼、耳廓阴影边缘连续；未检出换脸掩膜常见的半透明过渡带。',
        metric: '光照一致性',
        value: 94,
        severity: 'pass',
        modality: '视觉',
      },
      {
        title: '音画同步自然',
        detail:
          '爆破音与唇部闭合动作平均偏移 19ms，处于自然语音容差内，未发现区域性漂移。',
        metric: '音画同步',
        value: 96,
        severity: 'pass',
        modality: '时序',
      },
      {
        title: '频谱细节完整',
        detail:
          '高频泛音、房间混响与呼吸噪声连续，未观察到声码器截断或拼接点。',
        metric: '频谱自然度',
        value: 91,
        severity: 'pass',
        modality: '音频',
      },
      {
        title: '容器元数据一致',
        detail:
          '轨道时间戳单调递增，编码器信息与封装结构匹配；未发现二次转码或轨道替换痕迹。',
        metric: '元数据完整性',
        value: 88,
        severity: 'pass',
        modality: '元数据',
      },
    ],
  },
  'partial-edit': {
    id: 'partial-edit',
    label: '局部篡改 · 新闻素材',
    name: 'news_broll_cut_17.mp4',
    size: 100663296,
    type: 'video/mp4',
    kind: 'video',
    duration: 55.1,
    width: 1280,
    height: 720,
    score: 0.631,
    title: '疑似局部篡改',
    summary:
      '整体模态一致性尚可，但第 21–26 秒存在一次非连续场景切换与局部纹理复制，音频底噪在切点处发生突变。建议结合原始母带进一步复核。',
    segments: [{ from: 0.38, to: 0.47, label: '局部纹理复制' }],
    reasons: [
      {
        title: '局部纹理复制',
        detail:
          '画面右侧广告牌区域检测到 3 处高相似纹理块，块间位移不符合透视关系，疑似内容感知填充后的残留。',
        metric: '复制痕迹',
        value: 74,
        severity: 'medium',
        modality: '视觉',
      },
      {
        title: '底噪在切点突变',
        detail:
          '21.3s 处环境底噪功率谱倾斜度变化 4.1dB/oct，伴随 12ms 的静音缺口，提示音轨经过剪切。',
        metric: '底噪连续性',
        value: 67,
        severity: 'medium',
        modality: '音频',
      },
      {
        title: '元数据存在重封装',
        detail:
          '文件编码器标识与轨道创建时间相差 3 天，疑似经过二次封装，但尚不足以单独判定为伪造。',
        metric: '元数据一致性',
        value: 58,
        severity: 'low',
        modality: '元数据',
      },
    ],
  },
  'ai-anchor': {
    id: 'ai-anchor',
    label: '数字人播报 · 电商素材',
    name: 'digital_anchor_promo.mp4',
    size: 61865984,
    type: 'video/mp4',
    kind: 'video',
    duration: 29.4,
    width: 1080,
    height: 1920,
    score: 0.973,
    title: '高度疑似伪造',
    summary:
      '检测到完整的数字人生成链路特征：口型驱动与音频帧严格对齐但缺少自然滞后，眨眼周期呈固定分布，背景与人物边缘存在合成接缝。',
    segments: [
      { from: 0.18, to: 0.44, label: '口型驱动模板化' },
      { from: 0.58, to: 0.9, label: '边缘合成接缝' },
    ],
    reasons: [
      {
        title: '口型驱动模板化',
        detail:
          '音素到口型的映射误差稳定在 8ms 内，缺少自然人声的协同发音与滞后；连续 12 个音素使用同一组嘴型关键帧。',
        metric: '驱动模板度',
        value: 98,
        severity: 'high',
        modality: '时序',
      },
      {
        title: '眨眼周期固定',
        detail:
          '眨眼间隔呈 3.2s 固定周期，眼睑闭合曲线高度重复，与自然眨眼的对数正态分布不符。',
        metric: '生理自然度',
        value: 93,
        severity: 'high',
        modality: '视觉',
      },
      {
        title: '人物边缘合成接缝',
        detail:
          '肩部与背景交界处的边缘色差在 3 个区间内超过 7ΔE，且头发丝区域出现不自然的 alpha 混合。',
        metric: '边缘一致性',
        value: 91,
        severity: 'medium',
        modality: '视觉',
      },
    ],
  },
  'clean-podcast': {
    id: 'clean-podcast',
    label: '真实素材 · 播客录音',
    name: 'podcast_ep12_master.wav',
    size: 18874368,
    type: 'audio/wav',
    kind: 'audio',
    duration: 126.4,
    score: 0.113,
    title: '未发现伪造迹象',
    summary:
      '声纹、韵律与房间脉冲响应保持一致，未检出拼接点或声码器伪影。音频证据支持为真实录音。',
    segments: [],
    reasons: [
      {
        title: '房间混响连续',
        detail:
          '双声道脉冲响应在整段音频中保持稳定，混响衰减时间偏差小于 4%，未发现拼接导致的房间特征跳变。',
        metric: '混响一致性',
        value: 93,
        severity: 'pass',
        modality: '音频',
      },
      {
        title: '韵律分布自然',
        detail:
          '停顿长度、语速变化与呼吸间隔均落在自然人声参考区间内。',
        metric: '韵律自然度',
        value: 90,
        severity: 'pass',
        modality: '音频',
      },
    ],
  },
};

const VERDICT_META = {
  forged: {
    label: '高度疑似伪造',
    short: '伪造',
    tone: 'danger',
    risk: '高风险',
    action: '建议立即下架或拦截该内容，并保全原始文件与鉴别报告；如涉及传播，请同步平台风控与法务流程。',
  },
  suspicious: {
    label: '疑似局部篡改',
    short: '疑似',
    tone: 'warn',
    risk: '中风险',
    action: '建议暂缓发布，结合原始母带、拍摄设备与传播链路进行人工复核。',
  },
  authentic: {
    label: '未发现伪造迹象',
    short: '真实',
    tone: 'safe',
    risk: '低风险',
    action: '当前证据支持素材为真实采集，可进入正常发布流程；建议保留报告作为内容合规凭证。',
  },
};

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function hashSeed(input) {
  let h = 2166136261;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round(value, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes >= 1024 ** 3) return `${round(bytes / 1024 ** 3, 2)} GB`;
  if (bytes >= 1024 ** 2) return `${round(bytes / 1024 ** 2, 1)} MB`;
  if (bytes >= 1024) return `${round(bytes / 1024, 1)} KB`;
  return `${bytes} B`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function classify(score) {
  if (score >= 0.7) return 'forged';
  if (score >= 0.35) return 'suspicious';
  return 'authentic';
}

function makeId(seed) {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  // 每次分析生成独立报告编号；seed 仅用于保留调用签名。
  void seed;
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `JW-${date}-${suffix}`;
}

function buildTimeline(rng, base, duration, segments, tone) {
  const count = 76;
  const points = [];
  const segmentRanges = segments.map((segment) => ({
    start: segment.from,
    end: segment.to,
    score: segment.score || (tone === 'danger' ? 0.9 : 0.66),
  }));

  for (let i = 0; i < count; i += 1) {
    const ratio = i / (count - 1);
    const time = round(ratio * duration, 1);
    let value = base + (rng() - 0.5) * (tone === 'safe' ? 0.055 : 0.11);
    for (const range of segmentRanges) {
      if (ratio >= range.start && ratio <= range.end) {
        const bell = Math.sin(((ratio - range.start) / (range.end - range.start)) * Math.PI);
        value = Math.max(value, range.score - 0.08 + bell * 0.075 + (rng() - 0.5) * 0.04);
      }
    }
    if (rng() > 0.965) value += tone === 'safe' ? 0.02 : 0.07;
    points.push({ t: time, value: round(clamp(value, 0.015, 0.995), 3) });
  }
  return points;
}

function buildSegments(def, duration, tone) {
  if (!def || !def.length) return [];
  return def.map((segment, index) => ({
    id: `S${index + 1}`,
    start: round(segment.from * duration, 1),
    end: round(segment.to * duration, 1),
    score: round(tone === 'danger' ? 0.86 + index * 0.035 : 0.61 + index * 0.04, 3),
    label: segment.label,
    color: tone === 'danger' ? 'danger' : 'warn',
  }));
}

function pickReasons(sample, tone, kind, rng) {
  if (sample && sample.reasons) return sample.reasons;
  const noun = kind === 'audio' ? '音频' : '视频';
  if (tone === 'danger') {
    const pool = [
      {
        title: kind === 'audio' ? '声码器频谱伪影' : '面部融合边界异常',
        detail:
          kind === 'audio'
            ? '高频频段存在梳状能量缺口，基频轨迹在多个音节边界出现阶跃，与神经网络声码器输出特征一致。'
            : '面部轮廓边缘出现半透明过渡带，局部梯度方向与背景光照不一致，疑似生成掩膜融合残留。',
        metric: kind === 'audio' ? '声码器置信度' : '边界异常指数',
        value: 92 + Math.floor(rng() * 6),
        severity: 'high',
        modality: kind === 'audio' ? '音频' : '视觉',
      },
      {
        title: '时序一致性下降',
        detail: '关键事件的时间戳出现非物理跳变，局部区域的运动轨迹无法由同一相机模型解释。',
        metric: '时序异常度',
        value: 84 + Math.floor(rng() * 8),
        severity: 'medium',
        modality: '时序',
      },
      {
        title: '元数据与编码链不符',
        detail: '容器内编码器标识与轨道时间戳存在冲突，文件可能经过二次封装或轨道替换。',
        metric: '元数据异常度',
        value: 63 + Math.floor(rng() * 12),
        severity: 'low',
        modality: '元数据',
      },
    ];
    return pool;
  }
  if (tone === 'suspicious') {
    return [
      {
        title: '局部区域异常',
        detail: `在${noun}的短时区间内检测到纹理或频谱 discontinuity，但整体证据不足以单独支持伪造结论。`,
        metric: '局部异常指数',
        value: 61 + Math.floor(rng() * 9),
        severity: 'medium',
        modality: kind === 'audio' ? '音频' : '视觉',
      },
      {
        title: '元数据存在二次处理',
        detail: '文件封装时间与轨道创建时间不一致，提示经过转码或重封装；该现象也可能由正常剪辑产生。',
        metric: '元数据一致性',
        value: 55 + Math.floor(rng() * 10),
        severity: 'low',
        modality: '元数据',
      },
    ];
  }
  return [
    {
      title: '模态间高度一致',
      detail: `视觉、音频与时序证据在容差范围内相互印证，未发现可稳定复现的生成伪影。`,
      metric: '融合一致性',
      value: 91 + Math.floor(rng() * 5),
      severity: 'pass',
      modality: '融合',
    },
    {
      title: '采集噪声自然',
      detail: '传感器噪声、压缩块效应与房间混响连续，未发现拼接点或声码器截断。',
      metric: '噪声自然度',
      value: 87 + Math.floor(rng() * 6),
      severity: 'pass',
      modality: kind === 'audio' ? '音频' : '视觉',
    },
    {
      title: '元数据链路完整',
      detail: '轨道时间戳单调递增，编码参数与封装结构匹配，未检出轨道替换痕迹。',
      metric: '元数据完整性',
      value: 84 + Math.floor(rng() * 8),
      severity: 'pass',
      modality: '元数据',
    },
  ];
}

function buildModalities({ score, kind, rng, sample }) {
  const forged = score >= 0.5;
  const jitter = () => round((rng() - 0.5) * 0.07, 3);
  const visual = kind === 'audio' ? null : clamp(forged ? 0.88 + score * 0.09 + jitter() : 0.05 + rng() * 0.13);
  const audio = clamp(forged ? 0.65 + score * 0.2 + jitter() : 0.06 + rng() * 0.14);
  const temporal = clamp(forged ? 0.78 + score * 0.16 + jitter() : 0.04 + rng() * 0.1);
  const metadata = clamp(forged ? 0.46 + rng() * 0.24 : 0.08 + rng() * 0.12);

  const rows = [
    {
      id: 'visual',
      label: '视觉伪影',
      en: 'VISUAL',
      score: visual,
      weight: 0.38,
      note: kind === 'audio' ? '无视频轨道' : forged ? '面部边界 / 纹理异常' : '光照与纹理一致',
    },
    {
      id: 'audio',
      label: '音频克隆',
      en: 'AUDIO',
      score: audio,
      weight: 0.27,
      note: forged ? '频谱与韵律偏离' : '频谱细节完整',
    },
    {
      id: 'temporal',
      label: '时序一致性',
      en: 'TEMPORAL',
      score: temporal,
      weight: 0.23,
      note: forged ? '光流 / 音画同步异常' : '运动轨迹连续',
    },
    {
      id: 'metadata',
      label: '元数据',
      en: 'METADATA',
      score: metadata,
      weight: 0.12,
      note: forged ? '存在重封装迹象' : '封装链路完整',
    },
  ];

  if (kind === 'audio') {
    rows.shift();
    const total = rows.reduce((sum, row) => sum + row.weight, 0);
    rows.forEach((row) => {
      row.weight = round(row.weight / total, 2);
    });
  }

  return rows.map((row) => ({
    ...row,
    score: round(row.score, 3),
    value: Math.round(row.score * 100),
    status: row.score >= 0.7 ? 'danger' : row.score >= 0.4 ? 'warn' : 'safe',
  }));
}

function buildEvidenceFrames({ score, duration, kind, rng, tone }) {
  if (kind === 'audio') return [];
  const count = 3;
  const frames = [];
  for (let i = 0; i < count; i += 1) {
    const anchor = duration * (0.18 + i * 0.29);
    frames.push({
      index: 1240 + i * 386,
      time: round(anchor + rng() * 1.2, 1),
      box: {
        x: round(0.29 + (rng() - 0.5) * 0.035, 3),
        y: round(0.14 + (rng() - 0.5) * 0.02, 3),
        w: round(0.34 + rng() * 0.03, 3),
        h: round(0.46 + rng() * 0.03, 3),
      },
      heat: round(tone === 'danger' ? 0.62 + rng() * 0.32 : 0.08 + rng() * 0.12, 2),
      label:
        tone === 'danger'
          ? i === 1
            ? '光流断裂'
            : '融合边界'
          : tone === 'warn'
            ? '局部异常'
            : '采样正常',
      kind: tone === 'danger' ? 'danger' : tone === 'warn' ? 'warn' : 'safe',
    });
  }
  return frames;
}

function buildChecks({ sample, input, sha256, tone, width, height, duration }) {
  const isAudio = (sample ? sample.kind : input.kind) === 'audio';
  const resolution = width && height ? `${width}×${height}` : sample && sample.width ? `${sample.width}×${sample.height}` : '—';
  return [
    {
      key: '容器 / 编码',
      value: isAudio ? 'WAV / PCM 16-bit' : 'MP4 / H.264 High@L4.1',
      status: 'pass',
    },
    {
      key: isAudio ? '音频流' : '视频流',
      value: isAudio ? '48 kHz · Stereo · 1536 kbps' : `${resolution} · 29.97 fps`,
      status: 'pass',
    },
    ...(isAudio
      ? [{ key: '时长', value: formatDuration(duration), status: 'pass' }]
      : [{ key: '音频流', value: 'AAC LC · 48 kHz · Stereo', status: tone === 'danger' ? 'warn' : 'pass' }]),
    {
      key: '元数据一致性',
      value: tone === 'danger' ? '编码器与轨道时间戳存在 3 处冲突' : tone === 'warn' ? '检测到一次二次封装' : '时间戳与编码链一致',
      status: tone === 'danger' ? 'warn' : tone === 'warn' ? 'warn' : 'pass',
    },
    {
      key: 'SHA-256',
      value: sha256,
      status: 'pass',
      mono: true,
    },
  ];
}

function buildReasonsFromSample(sample, fallback) {
  if (sample && sample.reasons) return sample.reasons;
  return fallback;
}

function infer(input) {
  const sample = input.sampleId ? SAMPLE_DEFS[input.sampleId] : null;
  const kind = sample ? sample.kind : input.kind === 'audio' ? 'audio' : 'video';
  const seed = hashSeed(input.sha256 || `${input.name}:${input.size}:${kind}`);
  const rng = mulberry32(seed);

  let score;
  let tone;
  if (sample) {
    score = sample.score;
  } else {
    const roll = rng();
    if (roll < 0.4) score = 0.04 + rng() * 0.16;
    else if (roll < 0.64) score = 0.42 + rng() * 0.23;
    else score = 0.79 + rng() * 0.19;
  }
  score = round(score, 3);
  const verdict = classify(score);
  tone = verdict === 'forged' ? 'danger' : verdict === 'suspicious' ? 'warn' : 'safe';
  const meta = VERDICT_META[verdict];

  const duration =
    sample?.duration ||
    (Number.isFinite(Number(input.duration)) && Number(input.duration) > 0 ? Number(input.duration) : 36.4);
  const width = sample?.width || input.width || null;
  const height = sample?.height || input.height || null;
  const name = sample?.name || input.name || 'untitled_media';
  const size = sample?.size || input.size || 0;
  const type = sample?.type || input.type || (kind === 'audio' ? 'audio/wav' : 'video/mp4');
  const sha256 =
    input.sha256 ||
    crypto.createHash('sha256').update(`${name}:${size}:${seed}`).digest('hex');

  const segments = buildSegments(sample?.segments || [], duration, tone);
  const base = tone === 'safe' ? 0.09 : tone === 'warn' ? 0.39 : 0.36;
  const timeline = buildTimeline(rng, base, duration, sample?.segments || [], tone);
  const reasons = buildReasonsFromSample(sample, pickReasons(null, tone, kind, rng));
  const modalities = buildModalities({ score, kind, rng, sample });
  const evidenceFrames = buildEvidenceFrames({ score, duration, kind, rng, tone });
  const processingMs = Math.round(1800 + rng() * 1700);

  const confidence = round(Math.max(score, 1 - score), 3);
  const id = makeId(seed);
  const now = new Date();
  const completedAt = new Date(now.getTime() + processingMs);
  const anomalies = segments.length;

  let summary = sample?.summary;
  if (!summary) {
    if (tone === 'danger') {
      summary =
        kind === 'audio'
          ? '音频在频谱连续性、呼吸节律与声码器特征上同时出现异常，综合判定为高度疑似合成语音。建议结合原始录音进行复核。'
          : '视觉与时序模态检测到可复现的生成伪影，局部区域的光流与光照关系不符合自然采集规律，综合判定为高度疑似伪造。';
    } else if (tone === 'warn') {
      summary =
        '整体模态一致性尚可，但在局部区间检测到纹理或频谱异常。现有证据不足以直接判定伪造，建议人工复核原始母带。';
    } else {
      summary =
        '视觉、音频与时序模态均落在自然采集分布内，未检出可稳定复现的生成伪影。当前证据支持素材为真实采集。';
    }
  }

  const verdictTitle = sample?.title || meta.label;

  const evidenceNotes =
    tone === 'danger'
      ? kind === 'audio'
        ? ['基频阶跃点', '呼吸模板化', '高频梳状缺口']
        : ['面部融合边界', '口型相位偏移', '帧间光流断裂']
      : tone === 'warn'
        ? ['局部纹理复制', '底噪切点', '元数据重封装']
        : ['光照一致', '音画同步', '噪声连续'];

  return {
    id,
    caseNo: id,
    createdAt: now.toISOString(),
    completedAt: completedAt.toISOString(),
    processingMs,
    mode: input.mode === 'fast' ? 'fast' : 'deep',
    sampleId: sample?.id || null,
    isDemo: true,
    file: {
      name,
      size,
      type,
      kind,
      duration: round(duration, 1),
      durationLabel: formatDuration(duration),
      width,
      height,
      resolution: width && height ? `${width} × ${height}` : null,
      sizeLabel: formatBytes(size),
      sha256,
    },
    verdict,
    verdictLabel: verdictTitle,
    verdictShort: meta.short,
    tone,
    risk: meta.risk,
    score,
    confidence,
    fakeProbability: round(score * 100, 1),
    confidencePercent: round(confidence * 100, 1),
    summary,
    segments,
    segmentCount: anomalies,
    timeline,
    modalities,
    reasons,
    checks: buildChecks({ sample, input, sha256, tone, width, height, duration }),
    evidence: {
      frames: evidenceFrames,
      spectrogram: {
        hotStart: tone === 'safe' ? 0.1 : 0.3,
        hotEnd: tone === 'safe' ? 0.2 : 0.46,
        note: tone === 'danger' ? '7.6–11kHz 能量缺口' : '能量分布连续',
      },
      notes: evidenceNotes,
    },
    models: MODELS,
    chain: {
      region: process.env.HUAWEI_REGION || 'cn-east-3',
      object:
        input.objectUrl ||
        (process.env.OBS_BUCKET && process.env.OBS_ACCESS_KEY && process.env.OBS_SECRET_KEY
          ? `obs://${process.env.OBS_BUCKET}/evidence/${id}/source`
          : 'local://demo（OBS 未接入）'),
      database:
        String(process.env.STORAGE_MODE || 'json').toLowerCase() === 'rds'
          ? 'RDS for MySQL · verispect'
          : 'JSON file · data/reports.json',
      cache: process.env.REDIS_HOST
        ? 'Redis · task-progress（verdict 缓存未启用）'
        : 'memory · task-progress',
      inference:
        process.env.INFERENCE_MODE === 'modelarts'
          ? `ModelArts · ${process.env.MODELARTS_ENDPOINT || 'endpoint 未配置'}`
          : 'demo-engine · 本地演示推理',
      signature: crypto.createHash('sha256').update(`${id}:${sha256}:${now.toISOString()}`).digest('hex').slice(0, 40),
      retention: '演示环境 24h / 生产环境 180d',
    },
    action: meta.action,
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateTime(iso) {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * 生成可独立打开 / 打印的 HTML 鉴别报告。
 */
function buildReportHtml(report) {
  const toneColor = report.tone === 'danger' ? '#c8323a' : report.tone === 'warn' ? '#a86b13' : '#0d7a62';
  const modalityRows = report.modalities
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.label)}<span class="en">${escapeHtml(item.en)}</span></td>
        <td><div class="bar"><i style="width:${item.value}%;background:${item.status === 'danger' ? '#c8323a' : item.status === 'warn' ? '#b07818' : '#0d7a62'}"></i></div></td>
        <td class="num">${item.value}%</td>
        <td class="muted">${escapeHtml(item.note)}</td>
      </tr>`,
    )
    .join('');

  const reasonRows = report.reasons
    .map(
      (reason, index) => `
      <div class="reason">
        <div class="reason-index">0${index + 1}</div>
        <div>
          <h3>${escapeHtml(reason.title)} <span class="sev ${reason.severity}">${reason.severity === 'high' ? '强证据' : reason.severity === 'medium' ? '中证据' : reason.severity === 'pass' ? '一致性证据' : '弱证据'}</span></h3>
          <p>${escapeHtml(reason.detail)}</p>
          <div class="metric">${escapeHtml(reason.modality)} · ${escapeHtml(reason.metric)} <b>${reason.value}</b></div>
        </div>
      </div>`,
    )
    .join('');

  const timelineBars = report.timeline
    .map((point, index) => {
      const height = Math.max(4, Math.round(point.value * 100));
      const hot = report.segments.some((segment) => point.t >= segment.start && point.t <= segment.end);
      return `<i class="${hot ? 'hot' : ''}" style="height:${height}%" title="${point.t}s · ${Math.round(point.value * 100)}%"></i>`;
    })
    .join('');

  const segmentRows = report.segments.length
    ? report.segments
        .map(
          (segment) =>
            `<tr><td>${segment.start.toFixed(1)}s – ${segment.end.toFixed(1)}s</td><td>${escapeHtml(segment.label)}</td><td class="num">${Math.round(segment.score * 100)}%</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="3" class="muted">未发现达到阈值的可疑片段</td></tr>';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>鉴微鉴别报告 · ${escapeHtml(report.id)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f3f5f7; color: #16202b; font-family: "Microsoft YaHei UI", "PingFang SC", sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; min-height: 297mm; margin: 20px auto; background: #fff; padding: 30px 34px 34px; box-shadow: 0 12px 60px rgba(20,35,50,.12); }
  .top { display: flex; align-items: flex-start; justify-content: space-between; border-bottom: 2px solid #16202b; padding-bottom: 18px; }
  .brand { font-size: 22px; font-weight: 800; letter-spacing: .12em; }
  .brand small { display: block; font-size: 9px; letter-spacing: .28em; color: #68798a; font-weight: 600; margin-top: 3px; }
  .doc-meta { text-align: right; font-size: 10px; color: #68798a; line-height: 1.8; }
  .doc-meta b { color: #16202b; font-family: Consolas, monospace; }
  .verdict { margin-top: 26px; border-left: 5px solid ${toneColor}; padding: 4px 0 4px 18px; display: flex; justify-content: space-between; align-items: flex-end; }
  .verdict h1 { margin: 0 0 8px; font-size: 30px; letter-spacing: .02em; color: ${toneColor}; }
  .verdict p { margin: 0; color: #4e5e6e; font-size: 12px; line-height: 1.8; max-width: 560px; }
  .score { text-align: right; }
  .score b { display: block; font-family: Bahnschrift, Consolas, monospace; font-size: 46px; line-height: 1; color: ${toneColor}; }
  .score span { font-size: 10px; color: #68798a; letter-spacing: .12em; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 22px; }
  .card { border: 1px solid #dde4ea; padding: 14px 16px; }
  .card h2 { margin: 0 0 10px; font-size: 12px; letter-spacing: .1em; color: #344454; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { text-align: left; padding: 7px 6px; border-bottom: 1px solid #edf1f4; vertical-align: middle; }
  th { color: #7a8b9b; font-weight: 500; font-size: 9px; letter-spacing: .08em; text-transform: uppercase; }
  td.num { text-align: right; font-family: Consolas, monospace; }
  .en { display: block; font-size: 8px; color: #9aa8b6; letter-spacing: .12em; margin-top: 2px; }
  .bar { height: 5px; background: #edf1f4; width: 120px; }
  .bar i { display: block; height: 100%; }
  .muted { color: #7a8b9b; }
  .timeline { margin-top: 22px; border: 1px solid #dde4ea; padding: 16px; }
  .timeline-head { display: flex; justify-content: space-between; font-size: 10px; color: #68798a; margin-bottom: 12px; }
  .bars { height: 90px; display: flex; align-items: flex-end; gap: 2px; background: repeating-linear-gradient(to top, #edf1f4 0 1px, transparent 1px 22px); }
  .bars i { flex: 1; background: #b8c6d2; min-width: 2px; }
  .bars i.hot { background: ${toneColor}; }
  .reasons { margin-top: 22px; }
  .reason { display: grid; grid-template-columns: 38px 1fr; gap: 8px; padding: 13px 0; border-top: 1px solid #e7edf1; }
  .reason-index { font-family: Consolas, monospace; font-size: 18px; color: #b3c0cc; }
  .reason h3 { margin: 0 0 5px; font-size: 12.5px; }
  .reason p { margin: 0; color: #526272; font-size: 10.5px; line-height: 1.75; }
  .sev { font-size: 8px; padding: 1px 5px; margin-left: 5px; border: 1px solid #d6dee5; color: #718292; font-weight: 500; vertical-align: 2px; }
  .sev.high { border-color: #e2b6b8; color: #b02a33; }
  .metric { margin-top: 7px; font-size: 9.5px; color: #7a8b9b; }
  .metric b { color: ${toneColor}; font-family: Consolas, monospace; }
  .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #dde4ea; display: flex; justify-content: space-between; font-size: 8.5px; color: #8b9aa8; line-height: 1.7; }
  .stamp { border: 1px solid ${toneColor}; color: ${toneColor}; padding: 6px 10px; font-size: 9px; letter-spacing: .1em; transform: rotate(-2deg); }
  @media print { body { background: #fff; } .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; } .noprint { display: none; } }
  .noprint { text-align: center; margin: 12px 0 28px; }
  .noprint button { border: 0; background: #16202b; color: #fff; padding: 10px 18px; font-size: 12px; cursor: pointer; }
</style>
</head>
<body>
<div class="page">
  <div class="top">
    <div class="brand">鉴微 VERISPECT<small>MULTIMODAL FORENSIC REPORT</small></div>
    <div class="doc-meta">报告编号 <b>${escapeHtml(report.id)}</b><br>签发时间 ${escapeHtml(formatDateTime(report.completedAt))}<br>签发区域 ${escapeHtml(report.chain.region)}</div>
  </div>

  <div class="verdict">
    <div>
      <h1>${escapeHtml(report.verdictLabel)}</h1>
      <p>${escapeHtml(report.summary)}</p>
    </div>
    <div class="score"><b>${report.confidencePercent}<small style="font-size:18px">%</small></b><span>结论置信度 / ${escapeHtml(report.risk)}</span></div>
  </div>

  <div class="grid">
    <div class="card">
      <h2>检材信息 / EVIDENCE</h2>
      <table>
        <tr><th>文件名</th><td>${escapeHtml(report.file.name)}</td></tr>
        <tr><th>类型</th><td>${report.file.kind === 'audio' ? '音频' : '视频'} · ${escapeHtml(report.file.type)}</td></tr>
        <tr><th>大小 / 时长</th><td>${escapeHtml(report.file.sizeLabel)} · ${escapeHtml(report.file.durationLabel)}</td></tr>
        <tr><th>分辨率</th><td>${escapeHtml(report.file.resolution || '—')}</td></tr>
        <tr><th>SHA-256</th><td style="font-family:Consolas,monospace;font-size:8px;word-break:break-all">${escapeHtml(report.file.sha256)}</td></tr>
      </table>
    </div>
    <div class="card">
      <h2>多模态证据 / MODALITIES</h2>
      <table>
        <thead><tr><th>模态</th><th>异常指数</th><th></th><th>观察</th></tr></thead>
        <tbody>${modalityRows}</tbody>
      </table>
    </div>
  </div>

  <div class="timeline">
    <div class="timeline-head"><span>异常概率时间轴 / 0 – ${escapeHtml(report.file.durationLabel)}</span><span>红色区间为可疑片段</span></div>
    <div class="bars">${timelineBars}</div>
    <table style="margin-top:12px">
      <thead><tr><th>时间区间</th><th>片段描述</th><th style="text-align:right">异常度</th></tr></thead>
      <tbody>${segmentRows}</tbody>
    </table>
  </div>

  <div class="reasons">
    <h2 style="font-size:12px;letter-spacing:.1em;color:#344454;margin:0 0 4px">判定依据 / REASONING</h2>
    ${reasonRows}
  </div>

  <div class="footer">
    <div>本报告由鉴微 VeriSpect 自动生成，结论仅对本次送检样本有效。<br>模型：${escapeHtml(report.models.vision.name)} ${escapeHtml(report.models.vision.version)} · ${escapeHtml(report.models.audio.name)} ${escapeHtml(report.models.audio.version)} · ${escapeHtml(report.models.fusion.name)} ${escapeHtml(report.models.fusion.version)}<br>证据签名：${escapeHtml(report.chain.signature)}</div>
    <div class="stamp">VERISPECT / ${escapeHtml(report.verdictShort)}</div>
  </div>
</div>
<div class="noprint"><button onclick="window.print()">打印 / 导出 PDF</button></div>
</body>
</html>`;
}

module.exports = {
  MODELS,
  SAMPLE_DEFS,
  VERDICT_META,
  infer,
  buildReportHtml,
  formatBytes,
  formatDuration,
  __test: { classify, buildTimeline, hashSeed, mulberry32, clamp },
};
