'use strict';

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');

const execFileAsync = promisify(execFile);

function clamp(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function num(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseRate(value) {
  const text = String(value || '');
  const match = text.match(/^(\d+)\/(\d+)$/);
  if (match) {
    const denominator = Number(match[2]) || 1;
    return Number(match[1]) / denominator;
  }
  return num(value);
}

function stddev(values) {
  if (!values.length) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

async function probe(filePath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ], { timeout: 20000, maxBuffer: 4 * 1024 * 1024 });
  return JSON.parse(stdout);
}

function streamFacts(data) {
  const streams = Array.isArray(data.streams) ? data.streams : [];
  const video = streams.find((stream) => stream.codec_type === 'video') || null;
  const audio = streams.find((stream) => stream.codec_type === 'audio') || null;
  const format = data.format || {};
  const videoDuration = video ? num(video.duration) : null;
  const audioDuration = audio ? num(audio.duration) : null;
  const videoStart = video ? num(video.start_time) : null;
  const audioStart = audio ? num(audio.start_time) : null;
  return {
    formatName: format.format_name || '',
    duration: num(format.duration),
    size: num(format.size),
    bitRate: num(format.bit_rate),
    video: video ? {
      codec: video.codec_name || '',
      width: num(video.width),
      height: num(video.height),
      fps: parseRate(video.avg_frame_rate),
      duration: videoDuration,
      start: videoStart,
    } : null,
    audio: audio ? {
      codec: audio.codec_name || '',
      sampleRate: num(audio.sample_rate),
      channels: num(audio.channels),
      duration: audioDuration,
      start: audioStart,
    } : null,
    durationMismatch: videoDuration !== null && audioDuration !== null ? Math.abs(videoDuration - audioDuration) : null,
    startOffset: videoStart !== null && audioStart !== null ? Math.abs(videoStart - audioStart) : null,
  };
}

function metadataRisk(facts, ext) {
  let risk = 0;
  const notes = [];
  const expected = ext === '.wav' ? ['wav'] : ['mp4', 'mov'];
  if (!expected.some((name) => facts.formatName.includes(name))) {
    risk += 0.25;
    notes.push('容器与扩展名不一致');
  }
  if (!facts.duration) {
    risk += 0.1;
    notes.push('缺少格式时长');
  }
  if (facts.video && !['h264', 'hevc', 'vp9', 'av1'].includes(facts.video.codec)) {
    risk += 0.1;
    notes.push(`视频编码 ${facts.video.codec || '未知'}`);
  }
  if (facts.durationMismatch !== null && facts.durationMismatch > 0.5) {
    risk += 0.3;
    notes.push(`音视频时长差 ${facts.durationMismatch.toFixed(2)}s`);
  }
  if (facts.startOffset !== null && facts.startOffset > 0.2) {
    risk += 0.2;
    notes.push(`音视频起始偏差 ${facts.startOffset.toFixed(2)}s`);
  }
  return { score: clamp(risk), notes };
}

function temporalRisk(report, facts) {
  const timeline = (report.file.kind === 'video'
    ? report.timeline
    : ((report.audio && report.audio.timeline) || report.timeline) || [])
    .map((point) => Number(point.value))
    .filter((value) => Number.isFinite(value));
  const mean = timeline.length ? timeline.reduce((sum, value) => sum + value, 0) / timeline.length : 0;
  const deviation = stddev(timeline);
  const volatility = clamp(deviation / (Math.abs(mean) + 0.15));
  const sync = facts.startOffset !== null ? clamp(facts.startOffset / 0.5) : 0;
  const drift = facts.durationMismatch !== null ? clamp(facts.durationMismatch / 1.0) : 0;
  const score = clamp(volatility * 0.6 + (sync * 0.6 + drift * 0.4) * 0.4);
  return {
    score,
    windowCount: timeline.length,
    deviation,
    mean,
    startOffset: facts.startOffset,
    durationMismatch: facts.durationMismatch,
  };
}

function statusFor(score) {
  if (score >= 0.7) return 'danger';
  if (score >= 0.35) return 'warn';
  return 'safe';
}

function buildChecks(facts, temporal, metadata) {
  const checks = [];
  if (facts.video) {
    checks.push({
      key: '视频流',
      value: `${facts.video.codec || '—'} · ${facts.video.width || '?'}×${facts.video.height || '?'} · ${(facts.video.fps || 0).toFixed(2)} fps`,
      status: 'pass',
    });
  }
  if (facts.audio) {
    checks.push({
      key: '音频流',
      value: `${facts.audio.codec || '—'} · ${facts.audio.sampleRate || '?'} Hz · ${facts.audio.channels || '?'} ch`,
      status: 'pass',
    });
  }
  checks.push({ key: '容器', value: facts.formatName || '—', status: metadata.score >= 0.25 ? 'warn' : 'pass' });
  if (temporal.startOffset !== null) {
    checks.push({ key: '音视频起始偏差', value: `${temporal.startOffset.toFixed(3)} s`, status: temporal.startOffset > 0.2 ? 'warn' : 'pass' });
  }
  if (temporal.durationMismatch !== null) {
    checks.push({ key: '音视频时长差', value: `${temporal.durationMismatch.toFixed(3)} s`, status: temporal.durationMismatch > 0.5 ? 'warn' : 'pass' });
  }
  checks.push({ key: '时序窗口', value: `${temporal.windowCount} 个`, status: temporal.windowCount ? 'pass' : 'warn' });
  return checks;
}

async function enrich(report, meta) {
  if (!meta || !meta.path) return report;
  let probeData;
  try {
    probeData = await probe(meta.path);
  } catch (error) {
    report.checks = [
      ...(report.checks || []),
      { key: 'ffprobe', value: `失败：${error.message}`.slice(0, 120), status: 'warn' },
    ];
    report.evidence = report.evidence || {};
    report.evidence.notes = [...(report.evidence.notes || []), 'ffprobe 失败，未生成四维数据'];
    return report;
  }

  const facts = streamFacts(probeData);
  const ext = path.extname(meta.fileName || '').toLowerCase();
  const metadata = metadataRisk(facts, ext);
  const temporal = temporalRisk(report, facts);
  const visual = (report.modalities || []).find((item) => item.id === 'video');
  const audio = (report.modalities || []).find((item) => item.id === 'audio');

  const modalities = [];
  if (visual) {
    modalities.push({
      ...visual,
      weight: audio ? 0.38 : 0.7,
      riskLevel: visual.riskLevel || (visual.score >= 0.7 ? 'high' : visual.score >= 0.35 ? 'medium' : 'low'),
      riskScore: visual.score,
      note: `patch D3 ${Number(report.rawScore).toFixed(4)}`,
    });
  }
  if (audio) {
    const raw = Number(report.audioRawScore !== null && report.audioRawScore !== undefined ? report.audioRawScore : report.rawScore);
    const modelRisk = Number(audio.riskScore !== undefined ? audio.riskScore : audio.risk_score);
    const audioRisk = Number.isFinite(modelRisk) ? modelRisk : raw >= 0.7 ? 0.9 : raw >= 0.35 ? 0.5 : 0.1;
    modalities.push({
      ...audio,
      score: audioRisk,
      riskLevel: audio.riskLevel || (audioRisk >= 0.7 ? 'high' : audioRisk >= 0.35 ? 'medium' : 'low'),
      riskScore: audioRisk,
      rawScore: raw,
      value: Math.round(audioRisk * 100),
      displayValue: Number((raw * 100).toFixed(1)),
      displayUnit: 'raw %',
      weight: visual ? 0.27 : 0.8,
      note: `raw ${raw.toFixed(4)} · 风险带 ${Math.round(audioRisk * 100)}`,
      status: statusFor(audioRisk),
    });
  }
  modalities.push({
    id: 'temporal',
    label: '时序一致性',
    en: 'TEMPORAL',
    score: Number(temporal.score.toFixed(3)),
    riskLevel: temporal.score >= 0.7 ? 'high' : temporal.score >= 0.35 ? 'medium' : 'low',
    riskScore: temporal.score,
    weight: visual && audio ? 0.23 : visual ? 0.2 : 0.1,
    note: `窗口波动 ${temporal.deviation.toFixed(3)}，起始偏差 ${temporal.startOffset === null ? '—' : temporal.startOffset.toFixed(2) + 's'}`,
    value: Math.round(temporal.score * 100),
    status: statusFor(temporal.score),
  });
  modalities.push({
    id: 'metadata',
    label: '元数据',
    en: 'METADATA',
    score: Number(metadata.score.toFixed(3)),
    riskLevel: metadata.score >= 0.7 ? 'high' : metadata.score >= 0.35 ? 'medium' : 'low',
    riskScore: metadata.score,
    weight: visual && audio ? 0.12 : visual ? 0.1 : 0.1,
    note: metadata.notes.length ? metadata.notes.join('；') : '容器与流参数未见异常',
    value: Math.round(metadata.score * 100),
    status: statusFor(metadata.score),
  });

  const totalWeight = modalities.reduce((sum, item) => sum + item.weight, 0);
  const normalized = modalities.map((item) => ({ ...item, weight: item.weight / totalWeight }));
  const fakeProbability = normalized.reduce((sum, item) => sum + item.score * item.weight, 0);
  const verdict = fakeProbability >= 0.7 ? 'forged' : fakeProbability >= 0.35 ? 'suspicious' : 'authentic';
  const labels = verdict === 'forged'
    ? { label: '高度疑似伪造', short: '伪造', tone: 'danger', risk: '高风险', action: '四维融合达到伪造阈值；建议保全原件并人工复核。' }
    : verdict === 'suspicious'
      ? { label: '疑似伪造', short: '疑似', tone: 'warn', risk: '中风险', action: '四维融合落在灰区；建议人工复核，不要只看单一维度。' }
      : { label: '未发现伪造迹象', short: '真实', tone: 'safe', risk: '低风险', action: '四维融合低于可疑阈值；仍建议保留证据链并抽检。' };

  report.modalities = normalized;
  report.verdict = verdict;
  report.verdictLabel = labels.label;
  report.verdictShort = labels.short;
  report.tone = labels.tone;
  report.risk = labels.risk;
  report.action = labels.action;
  report.fakeProbability = Number((fakeProbability * 100).toFixed(1));
  report.riskScore = Number(fakeProbability.toFixed(4));
  report.risk_score = Number(fakeProbability.toFixed(4));
  report.riskLevel = fakeProbability >= 0.7 ? 'high' : fakeProbability >= 0.35 ? 'medium' : 'low';
  report.risk_level = report.riskLevel;
  report.scoreLabel = '综合风险分';
  report.score = Number(fakeProbability.toFixed(4));
  report.confidence = Number(Math.max(fakeProbability, 1 - fakeProbability).toFixed(4));
  report.confidencePercent = Number((Math.max(fakeProbability, 1 - fakeProbability) * 100).toFixed(1));
  report.technical = facts;
  report.checks = [...(report.checks || []), ...buildChecks(facts, temporal, metadata)];
  report.summary = `四维融合：视觉 ${visual ? Math.round(visual.score * 100) : '—'}、音频原始分 ${audio ? Math.round((Number(report.audioRawScore !== null && report.audioRawScore !== undefined ? report.audioRawScore : report.rawScore)) * 100) : '—'}、时序 ${Math.round(temporal.score * 100)}、元数据 ${Math.round(metadata.score * 100)}；加权后 ${report.fakeProbability}%。时序基于 ${temporal.windowCount} 个窗口和音视频起始/时长偏差，元数据来自 ffprobe 实际解析。`;
  report.reasons = [
    ...(report.reasons || []),
    {
      title: '时序一致性',
      detail: `窗口分数标准差 ${temporal.deviation.toFixed(4)}；音视频起始偏差 ${temporal.startOffset === null ? '无音轨' : temporal.startOffset.toFixed(3) + ' s'}；时长差 ${temporal.durationMismatch === null ? '—' : temporal.durationMismatch.toFixed(3) + ' s'}。`,
      metric: '时序风险',
      value: Math.round(temporal.score * 100),
      severity: temporal.score >= 0.7 ? 'high' : temporal.score >= 0.35 ? 'medium' : 'pass',
      modality: '时序',
    },
    {
      title: '元数据一致性',
      detail: `ffprobe：${facts.formatName || '未知容器'}；视频 ${facts.video ? `${facts.video.codec} ${facts.video.width}×${facts.video.height}` : '无'}；音频 ${facts.audio ? `${facts.audio.codec} ${facts.audio.sampleRate}Hz ${facts.audio.channels}ch` : '无'}。${metadata.notes.length ? '异常：' + metadata.notes.join('；') : '未发现封装异常。'}`,
      metric: '元数据风险',
      value: Math.round(metadata.score * 100),
      severity: metadata.score >= 0.7 ? 'high' : metadata.score >= 0.35 ? 'medium' : 'pass',
      modality: '元数据',
    },
  ];
  return report;
}

module.exports = { enrich, __test: { streamFacts, metadataRisk, temporalRisk } };
