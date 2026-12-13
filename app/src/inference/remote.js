'use strict';

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { formatBytes, formatDuration } = require('../engine');
const execFileAsync = promisify(execFile);

const DEFAULT_BASE = 'http://10.21.244.228:8011';
const MAX_BYTES = Number(process.env.MODEL_MAX_BYTES || 32 * 1024 * 1024);
const TIMEOUT_MS = Number(process.env.MODEL_TIMEOUT_MS || 180000);

function apiBase() {
  return String(process.env.MODEL_API_BASE || DEFAULT_BASE).replace(/\/+$/, '');
}

function token() {
  return String(process.env.MODEL_API_TOKEN || '').trim();
}

function makeError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function wavDuration(buffer) {
  if (
    buffer.length < 44 ||
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return null;
  }
  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const payload = offset + 8;
    if (id === 'fmt ' && payload + 16 <= buffer.length) {
      byteRate = buffer.readUInt32LE(payload + 8);
    }
    if (id === 'data') {
      dataSize = size;
      break;
    }
    offset = payload + size + (size % 2);
  }
  if (!byteRate || !dataSize) return null;
  return dataSize / byteRate;
}

function postBuffer(url, body, authToken) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const client = target.protocol === 'https:' ? https : http;
    const request = client.request(
      target,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/octet-stream',
          'Content-Length': body.length,
          Accept: 'application/json',
        },
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > 1024 * 1024) {
            request.destroy(makeError(502, 'MODEL_RESPONSE_TOO_LARGE', '模型返回内容过大'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let data = {};
          try {
            data = raw ? JSON.parse(raw) : {};
          } catch {
            data = {};
          }
          if (response.statusCode === 200) {
            resolve(data);
            return;
          }
          const detail = data && data.detail ? data.detail : {};
          const code = typeof detail === 'string' ? detail : detail.code || 'MODEL_ERROR';
          const message =
            response.statusCode === 401
              ? '模型令牌错误或缺失'
              : response.statusCode === 413
                ? '文件超过模型 32 MiB 上限'
                : response.statusCode === 415
                  ? '请求类型不被模型接受'
                  : response.statusCode === 504
                    ? '模型推理超时'
                    : `模型返回 HTTP ${response.statusCode}`;
          reject(makeError(response.statusCode === 401 ? 502 : 502, code, message));
        });
      },
    );

    request.setTimeout(TIMEOUT_MS, () => {
      request.destroy(makeError(504, 'MODEL_TIMEOUT', '模型推理超时'));
    });
    request.on('error', (error) => {
      if (error.statusCode) reject(error);
      else reject(makeError(502, 'MODEL_CONNECTION_FAILED', `无法连接模型服务：${error.message}`));
    });
    request.end(body);
  });
}

function dateId() {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  return `JW-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function chainFor({ id, sha256, modelId, createdAt, objectUrl }) {
  return {
    region: process.env.HUAWEI_REGION || 'cn-east-3',
    object:
      objectUrl ||
      (process.env.OBS_BUCKET && process.env.OBS_ACCESS_KEY && process.env.OBS_SECRET_KEY
        ? `obs://${process.env.OBS_BUCKET}/evidence/${id}/source`
        : 'local://demo（OBS 未接入）'),
    database:
      String(process.env.STORAGE_MODE || 'json').toLowerCase() === 'rds'
        ? 'RDS for MySQL · verispect'
        : 'JSON file · data/reports.json',
    cache: process.env.REDIS_HOST ? 'Redis · task-progress（verdict 缓存未启用）' : 'memory · task-progress',
    inference: `remote · ${modelId}`,
    signature: crypto.createHash('sha256').update(`${id}:${sha256}:${createdAt}`).digest('hex').slice(0, 40),
    retention: '演示环境 24h / 生产环境 180d',
  };
}

function verdictFor(fakeProbability) {
  if (fakeProbability >= 0.7) {
    return {
      verdict: 'forged',
      verdictLabel: '高度疑似伪造',
      verdictShort: '伪造',
      tone: 'danger',
      risk: '高风险',
      action: '建议结合原始母带人工复核；当前阈值尚未正式校准，报告仅作辅助筛查。',
    };
  }
  if (fakeProbability >= 0.35) {
    return {
      verdict: 'suspicious',
      verdictLabel: '疑似伪造',
      verdictShort: '疑似',
      tone: 'warn',
      risk: '中风险',
      action: '建议保留原始文件并人工复核；当前阈值尚未正式校准。',
    };
  }
  return {
    verdict: 'authentic',
    verdictLabel: '未发现伪造迹象',
    verdictShort: '真实',
    tone: 'safe',
    risk: '低风险',
    action: '当前分数低于实验阈值；仍建议保留报告作为内容合规凭证。',
  };
}

function audioRiskFor(score) {
  if (score >= 0.70) return 0.9;
  if (score >= 0.35) return 0.5;
  return 0.1;
}

function videoRiskFor(score, fakeThreshold, realThreshold) {
  if (score <= fakeThreshold) return 0.9;
  if (score < realThreshold) return 0.5;
  return 0.1;
}

function riskLevelFor(score) {
  if (score >= 0.7) return 'high';
  if (score >= 0.35) return 'medium';
  return 'low';
}

function normalizeRiskScore(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(1, numeric));
}

function normalizeRiskLevel(value, score) {
  if (value === 'high' || value === 'medium' || value === 'low') return value;
  return riskLevelFor(score);
}

function videoVerdict(score, fakeThreshold, realThreshold) {
  if (score <= fakeThreshold) {
    return {
      verdict: 'forged',
      verdictLabel: '高度疑似伪造',
      verdictShort: '伪造',
      tone: 'danger',
      risk: '高风险',
      action: '视频分数落入低分可疑段；建议结合原始母带人工复核，当前阈值仍为实验值。',
      fakeProbability: 0.9,
    };
  }
  if (score >= realThreshold) {
    return {
      verdict: 'authentic',
      verdictLabel: '未发现伪造迹象',
      verdictShort: '真实',
      tone: 'safe',
      risk: '低风险',
      action: '视频分数高于实验真实阈值；仍建议保留原始文件并人工抽检。',
      fakeProbability: 0.1,
    };
  }
  return {
    verdict: 'suspicious',
    verdictLabel: '疑似伪造',
    verdictShort: '疑似',
    tone: 'warn',
    risk: '中风险',
    action: '视频分数落在实验灰区；不要仅凭该分数下结论，建议人工复核。',
    fakeProbability: 0.5,
  };
}

function buildReport({ meta, kind, duration, data, audioData, audioError, elapsedMs, startedAt }) {
  const modelId = data.model_id || 'remote-model';
  const rawScore = Number(data.score);
  if (!Number.isFinite(rawScore)) {
    throw makeError(502, 'MODEL_BAD_SCORE', '模型没有返回有效 score');
  }
  const audioRawScore = audioData && Number.isFinite(Number(audioData.score)) ? Number(audioData.score) : null;
  const audioProbability = audioRawScore === null ? null : Math.max(0, Math.min(1, audioRawScore));
  const audioFallbackRisk = audioProbability === null ? null : audioRiskFor(audioProbability);
  const audioModelRisk = audioProbability === null ? null : normalizeRiskScore(audioData.risk_score, null);
  const audioRisk = audioFallbackRisk;
  const audioRiskLevel = audioProbability === null ? null : riskLevelFor(audioRisk);
  const audioMeta = audioProbability === null ? null : {
    ...verdictFor(audioRisk),
    fakeProbability: audioRisk,
    rawScore: audioProbability,
    riskScore: audioRisk,
    riskLevel: audioRiskLevel,
    modelRiskScore: audioModelRisk,
    modelRiskLevel: audioData.risk_level || null,
  };

  let fakeProbability;
  let scoreDirection;
  let calibration;
  let scope;
  let timeline = [];
  let segments = [];
  let videoMeta = null;
  let effectiveRiskScore = null;
  let effectiveRiskLevel = null;
  if (kind === 'audio') {
    const audioRiskScore = audioRiskFor(rawScore);
    const audioRiskLevel = riskLevelFor(audioRiskScore);
    const modelRiskScore = normalizeRiskScore(data.risk_score, null);
    fakeProbability = audioRiskScore;
    scoreDirection = 'higher_is_fake';
    calibration = '实验阈值：score < 0.35 → risk 0.1，0.35–0.70 → risk 0.5，score >= 0.70 → risk 0.9（BFF 按原始分计算）';
    const windows = Array.isArray(data.windows)
      ? data.windows
          .map((item) => ({
            start: Number(item.start_seconds),
            end: Number(item.end_seconds),
            score: Number(item.score),
            risk_score: item.risk_score,
            risk_level: item.risk_level,
          }))
          .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && Number.isFinite(item.score))
          .map((item) => {
            const riskScore = audioRiskFor(item.score);
            return {
              ...item,
              riskScore,
              riskLevel: riskLevelFor(riskScore),
              modelRiskScore: normalizeRiskScore(item.risk_score, null),
              modelRiskLevel: item.risk_level || null,
            };
          })
      : [];
    timeline = windows.map((item) => ({
      t: item.start,
      value: item.riskScore,
      score: item.score,
      riskLevel: item.riskLevel,
      riskScore: item.riskScore,
      risk_level: item.riskLevel,
      risk_score: item.riskScore,
      modelRiskScore: item.modelRiskScore,
      modelRiskLevel: item.modelRiskLevel,
    }));
    segments = windows
      .filter((item) => item.riskScore >= 0.7)
      .map((item, index) => ({
        id: `W${index + 1}`,
        start: item.start,
        end: item.end,
        score: item.riskScore,
        riskScore: item.riskScore,
        riskLevel: item.riskLevel,
        risk_score: item.riskScore,
        risk_level: item.riskLevel,
        label: '模型高风险窗口',
        color: 'danger',
      }));
    scope = windows.length ? `整段音频（${windows.length} 个模型窗口）` : '整段音频';
    effectiveRiskScore = audioRiskScore;
    effectiveRiskLevel = audioRiskLevel;
  } else {
    const fakeThreshold = Number(process.env.VIDEO_FAKE_THRESHOLD || 1);
    const realThreshold = Number(process.env.VIDEO_REAL_THRESHOLD || 4);
    if (!Number.isFinite(fakeThreshold) || !Number.isFinite(realThreshold) || realThreshold <= fakeThreshold) {
      throw makeError(
        422,
        'VIDEO_CALIBRATION_REQUIRED',
        '视频阈值无效：需要 VIDEO_FAKE_THRESHOLD < VIDEO_REAL_THRESHOLD。',
      );
    }

    const windows = Array.isArray(data.windows)
      ? data.windows
          .map((item) => ({
            start: Number(item.start_seconds),
            end: Number(item.end_seconds),
            score: Number(item.score),
            risk_score: item.risk_score,
            risk_level: item.risk_level,
          }))
          .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && Number.isFinite(item.score))
          .map((item) => {
            const riskScore = videoRiskFor(item.score, fakeThreshold, realThreshold);
            return {
              ...item,
              riskScore,
              riskLevel: riskLevelFor(riskScore),
              modelRiskScore: normalizeRiskScore(item.risk_score, null),
              modelRiskLevel: item.risk_level || null,
            };
          })
      : [];
    timeline = windows.map((item) => ({
      t: item.start,
      value: item.riskScore,
      score: item.score,
      riskLevel: item.riskLevel,
      riskScore: item.riskScore,
      risk_level: item.riskLevel,
      risk_score: item.riskScore,
      modelRiskScore: item.modelRiskScore,
      modelRiskLevel: item.modelRiskLevel,
    }));
    segments = windows
      .filter((item) => item.riskScore >= 0.7)
      .map((item, index) => ({
        id: `V${index + 1}`,
        start: item.start,
        end: item.end,
        score: item.riskScore,
        riskScore: item.riskScore,
        riskLevel: item.riskLevel,
        risk_score: item.riskScore,
        risk_level: item.riskLevel,
        label: '模型高风险窗口',
        color: 'danger',
      }));

    const fallbackVideoRisk = videoRiskFor(rawScore, fakeThreshold, realThreshold);
    effectiveRiskScore = fallbackVideoRisk;
    effectiveRiskLevel = riskLevelFor(effectiveRiskScore);
    videoMeta = {
      ...verdictFor(effectiveRiskScore),
      fakeProbability: effectiveRiskScore,
      riskScore: effectiveRiskScore,
      riskLevel: effectiveRiskLevel,
      modelRiskScore: normalizeRiskScore(data.risk_score, null),
      modelRiskLevel: data.risk_level || null,
    };
    fakeProbability = effectiveRiskScore;
    scoreDirection = 'lower_is_suspicious';
    calibration = `实验三段阈值：fake<=${fakeThreshold}，suspicious 中间，real>=${realThreshold}（BFF 按原始分计算；待正式校准）${audioMeta ? '；音频阈值 0.70/0.35' : '；未取得音轨'}`;
    scope = windows.length ? `视频窗口（${windows.length} 个模型窗口）` : '整段视频';
  }

  let metaInfo = kind === 'audio' ? verdictFor(fakeProbability) : videoMeta;
  if (kind === 'video' && videoMeta && audioMeta) {
    const forgedCount = [videoMeta.verdict, audioMeta.verdict].filter((value) => value === 'forged').length;
    const authenticCount = [videoMeta.verdict, audioMeta.verdict].filter((value) => value === 'authentic').length;
    if (forgedCount === 2) {
      metaInfo = {
        ...videoMeta,
        verdict: 'forged',
        verdictLabel: '高度疑似伪造（音视频双路命中）',
        verdictShort: '伪造',
        tone: 'danger',
        risk: '高风险',
        action: '音频和视频两路均落入伪造段；建议立即保全原件并人工复核。',
      };
    } else if (forgedCount === 1 && authenticCount === 0) {
      metaInfo = {
        ...videoMeta,
        verdict: 'forged',
        verdictLabel: '高度疑似伪造（单路强证据）',
        verdictShort: '伪造',
        tone: 'danger',
        risk: '高风险',
        action: '音频或视频单路已落入伪造段，另一路未判定为真实；建议人工复核。',
      };
    } else if (forgedCount === 1 && authenticCount === 1) {
      metaInfo = {
        ...videoMeta,
        verdict: 'suspicious',
        verdictLabel: '疑似伪造（音视频结论冲突）',
        verdictShort: '疑似',
        tone: 'warn',
        risk: '中风险',
        action: '音频与视频结论冲突，不能直接判真或判假；建议人工复核两路原始证据。',
      };
    } else if (authenticCount === 2) {
      metaInfo = {
        ...videoMeta,
        verdict: 'authentic',
        verdictLabel: '音视频均未发现伪造迹象',
        verdictShort: '真实',
        tone: 'safe',
        risk: '低风险',
        action: '音频与视频分数均高于实验真实阈值；仍建议保留报告并抽检。',
      };
    } else {
      metaInfo = {
        ...videoMeta,
        verdict: 'suspicious',
        verdictLabel: '疑似伪造（至少一路灰区）',
        verdictShort: '疑似',
        tone: 'warn',
        risk: '中风险',
        action: '至少一路落在实验灰区，建议人工复核，不要仅凭单一模态下结论。',
      };
    }
    fakeProbability = videoMeta.fakeProbability * 0.65 + audioMeta.fakeProbability * 0.35;
  }
  const reportId = dateId();
  const createdAt = new Date().toISOString();
  const completedAt = new Date(Date.now()).toISOString();
  const fileSize = Number(meta.size) || 0;
  const videoWindowEnd = kind === 'video' && Array.isArray(data.windows)
    ? Math.max(0, ...data.windows.map((item) => Number(item.end_seconds) || 0))
    : 0;
  const durationValue = Number(duration) || videoWindowEnd || 0;
  const modelLabel = kind === 'audio' ? 'Remote Audio' : 'Remote Video';
  const modalityList = kind === 'audio'
    ? [{
        id: 'audio',
        label: '音频克隆',
        en: 'AUDIO',
        score: Number(fakeProbability.toFixed(3)),
        riskLevel: effectiveRiskLevel,
        riskScore: effectiveRiskScore,
        risk_level: effectiveRiskLevel,
        risk_score: effectiveRiskScore,
        rawScore,
        weight: 1,
        note: `raw ${rawScore.toFixed(4)}`,
        value: Math.round(fakeProbability * 100),
        status: metaInfo.tone === 'danger' ? 'danger' : metaInfo.tone === 'warn' ? 'warn' : 'safe',
      }]
    : [
        {
          id: 'video',
          label: '视觉伪造',
          en: 'VISUAL',
          score: Number((videoMeta ? videoMeta.fakeProbability : fakeProbability).toFixed(3)),
          riskLevel: videoMeta ? videoMeta.riskLevel : riskLevelFor(fakeProbability),
          riskScore: videoMeta ? videoMeta.fakeProbability : fakeProbability,
          risk_level: videoMeta ? videoMeta.riskLevel : riskLevelFor(fakeProbability),
          risk_score: videoMeta ? videoMeta.fakeProbability : fakeProbability,
          rawScore,
          weight: audioMeta ? 0.65 : 1,
          note: `patch D3 ${rawScore.toFixed(4)}`,
          value: Math.round((videoMeta ? videoMeta.fakeProbability : fakeProbability) * 100),
          status: videoMeta && videoMeta.tone === 'danger' ? 'danger' : videoMeta && videoMeta.tone === 'warn' ? 'warn' : 'safe',
        },
        ...(audioMeta ? [{
          id: 'audio',
          label: '音频克隆',
          en: 'AUDIO',
          score: Number(audioMeta.fakeProbability.toFixed(3)),
          riskLevel: audioMeta.riskLevel,
          riskScore: audioMeta.fakeProbability,
          risk_level: audioMeta.riskLevel,
          risk_score: audioMeta.fakeProbability,
          rawScore: audioRawScore,
          weight: 0.35,
          note: `raw ${audioRawScore.toFixed(4)}`,
          value: Math.round(audioMeta.fakeProbability * 100),
          status: audioMeta.tone === 'danger' ? 'danger' : audioMeta.tone === 'warn' ? 'warn' : 'safe',
        }] : []),
      ];

  return {
    id: reportId,
    caseNo: reportId,
    createdAt,
    completedAt,
    processingMs: Math.max(0, Math.round(elapsedMs)),
    mode: 'deep',
    sampleId: null,
    isDemo: false,
    file: {
      name: meta.fileName,
      size: fileSize,
      type: meta.mime,
      kind,
      duration: durationValue,
      durationLabel: formatDuration(durationValue),
      width: null,
      height: null,
      resolution: null,
      sizeLabel: formatBytes(fileSize),
      sha256: meta.sha256,
      object: meta.objectUrl || null,
    },
    verdict: metaInfo.verdict,
    verdictLabel: metaInfo.verdictLabel,
    verdictShort: metaInfo.verdictShort,
    tone: metaInfo.tone,
    risk: metaInfo.risk,
    riskLevel: riskLevelFor(fakeProbability),
    risk_level: riskLevelFor(fakeProbability),
    riskScore: Number(fakeProbability.toFixed(4)),
    risk_score: Number(fakeProbability.toFixed(4)),
    modelRiskScore: normalizeRiskScore(data.risk_score, null),
    modelRiskLevel: data.risk_level || null,
    model_risk_score: normalizeRiskScore(data.risk_score, null),
    model_risk_level: data.risk_level || null,
    rawScore,
    scoreLabel: '综合风险分',
    score: Number(fakeProbability.toFixed(4)),
    confidence: Number(Math.max(fakeProbability, 1 - fakeProbability).toFixed(4)),
    fakeProbability: Number((fakeProbability * 100).toFixed(1)),
    confidencePercent: Number((Math.max(fakeProbability, 1 - fakeProbability) * 100).toFixed(1)),
    summary:
      kind === 'audio'
        ? `真实模型返回音频伪造分数 ${rawScore.toFixed(4)}（越高越可疑）。${timeline.length ? `模型返回 ${timeline.length} 个窗口，已标出超过实验阈值的窗口。` : ''}当前使用实验阈值，尚未正式校准，结论仅供参考。`
        : `真实视频模型返回 patch-weighted D3 分数 ${rawScore.toFixed(4)}（越低越可疑）。${timeline.length ? `视频返回 ${timeline.length} 个窗口，低于实验阈值的窗口已标出。` : ''}${audioRawScore !== null ? ` 同时抽取音轨，音频伪造分数 ${audioRawScore.toFixed(4)}（越高越可疑）。` : ' 未取得视频音轨，仅输出视觉分支。'}${audioError ? ` ${audioError}` : ''}阈值均为实验值，结论仅作辅助筛查。`,
    segments,
    segmentCount: segments.length,
    timeline,
    audio: audioMeta
      ? {
          modelId: audioData.model_id || 'remote-audio',
          rawScore: audioRawScore,
          fakeProbability: Number((audioMeta.fakeProbability * 100).toFixed(1)),
          riskScore: audioMeta.fakeProbability,
          riskLevel: audioMeta.riskLevel,
          risk_score: audioMeta.fakeProbability,
          risk_level: audioMeta.riskLevel,
          verdict: audioMeta.verdict,
          verdictShort: audioMeta.verdictShort,
          windows: Array.isArray(audioData.windows) ? audioData.windows.length : 0,
          timeline: Array.isArray(audioData.windows)
            ? audioData.windows.map((item) => {
                const riskScore = normalizeRiskScore(item.risk_score, audioRiskFor(Number(item.score)));
                return {
                  t: Number(item.start_seconds),
                  value: riskScore,
                  score: Number(item.score),
                  riskLevel: normalizeRiskLevel(item.risk_level, riskScore),
                  riskScore,
                };
              })
            : [],
          latencyMs: Number(audioData.elapsed_ms) || null,
          error: audioError,
        }
      : null,
    audioRawScore,
    audioError,
    modalities: modalityList,
    reasons: [
      {
        title: '真实模型评分',
        detail: `模型 ${modelId} 返回 ${kind === 'audio' ? '伪造分数' : 'patch-weighted D3 分数'} ${rawScore.toFixed(6)}；${kind === 'audio' ? '数值越高越偏伪造' : '数值越低越偏伪造'}。`,
        metric: kind === 'audio' ? '伪造分数' : '可疑度',
        value: kind === 'audio' ? Math.round(rawScore * 100) : Math.round(fakeProbability * 100),
        severity: metaInfo.tone === 'danger' ? 'high' : metaInfo.tone === 'warn' ? 'medium' : 'pass',
        modality: kind === 'audio' ? '音频' : '视觉',
      },
      ...(kind === 'video' && audioMeta
        ? [{
            title: '音频分支评分',
            detail: `从视频抽取音轨后，音频模型返回伪造分数 ${audioRawScore.toFixed(6)}（越高越可疑），判定为${audioMeta.verdictShort}。`,
            metric: '音频伪造分数',
            value: Math.round(audioProbability * 100),
            severity: audioMeta.tone === 'danger' ? 'high' : audioMeta.tone === 'warn' ? 'medium' : 'pass',
            modality: '音频',
          }]
        : []),
      ...(timeline.length
        ? [{
            title: '窗口级时间定位',
            detail: `模型返回 ${timeline.length} 个窗口分数，报告可按窗口定位到可疑区间；当前粒度是窗口级，不是逐帧级。`,
            metric: '模型窗口数',
            value: timeline.length,
            severity: 'pass',
            modality: '元数据',
          }]
        : [{
            title: '缺少时间定位',
            detail: '当前模型接口只返回整段分数，没有逐帧/逐窗口分数，因此不生成可疑时间段与关键帧证据。',
            metric: '模型输出粒度',
            value: 0,
            severity: 'low',
            modality: '元数据',
          }]),
    ],
    checks: [
      { key: '模型', value: modelId, status: 'pass' },
      { key: '分析范围', value: scope, status: 'warn' },
      { key: '分数方向', value: scoreDirection, status: 'pass' },
      { key: '校准', value: calibration, status: 'warn' },
      ...(timeline.length ? [{ key: '模型窗口', value: String(timeline.length), status: 'pass' }] : []),
      { key: 'SHA-256', value: meta.sha256, status: 'pass', mono: true },
    ],
    evidence: {
      frames: [],
      spectrogram: {
        hotStart: 0,
        hotEnd: 0,
        note: timeline.length ? '模型窗口分数' : '模型仅返回整段分数',
      },
      notes: [
        '真实远程模型结果',
        timeline.length ? `${timeline.length} 个模型窗口，窗口级时间定位` : '无时间轴/热力图',
        ...(kind === 'video' ? [timeline.length ? '视频为窗口级分数，不是逐帧定位' : '视频仅返回整段分数'] : []),
      ],
    },
    models: {
      [kind]: { id: modelId, name: modelLabel, version: 'remote', task: kind === 'audio' ? '音频反欺骗' : '视频伪造检测' },
      ...(kind === 'video' && audioMeta
        ? { audio: { id: audioData.model_id || 'remote-audio', name: 'Remote Audio', version: 'remote', task: '视频音轨反欺骗' } }
        : {}),
      fusion: { id: 'remote-fusion', name: 'Remote Adapter', version: 'v1', task: '本地适配器映射' },
    },
    chain: chainFor({ id: reportId, sha256: meta.sha256, modelId, createdAt, objectUrl: meta.objectUrl }),
    action: metaInfo.action,
    calibration: 'provisional',
    calibrationNote: calibration,
    rawScore,
    scoreDirection,
    analysisScope: scope,
    modelId,
    modelLatencyMs: Number(data.elapsed_ms) || null,
    startedAt,
  };
}

async function extractAudio(videoPath) {
  const target = path.join(os.tmpdir(), `verispect-${crypto.randomBytes(5).toString('hex')}.wav`);
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', videoPath,
      '-vn',
      '-ac', '1',
      '-ar', '16000',
      '-c:a', 'pcm_s16le',
      target,
    ], { timeout: 30000, maxBuffer: 1024 * 1024 });
    const stat = await fs.stat(target);
    if (!stat.size) throw new Error('抽取到的音轨为空');
    return target;
  } catch (error) {
    await fs.unlink(target).catch(() => {});
    throw error;
  }
}

async function analyze({ meta, kind, duration }) {
  if (!meta || !meta.path) {
    throw makeError(400, 'REMOTE_REQUIRES_FILE', '远程模型模式必须上传文件，演示样本只能用于 Mock。');
  }
  if (!token()) {
    throw makeError(503, 'MODEL_TOKEN_MISSING', '未配置 MODEL_API_TOKEN。');
  }
  if (kind === 'video' && !Number.isFinite(Number(process.env.VIDEO_REAL_THRESHOLD))) {
    throw makeError(
      422,
      'VIDEO_CALIBRATION_REQUIRED',
      '视频阈值尚未配置；请设置 VIDEO_REAL_THRESHOLD / VIDEO_FAKE_THRESHOLD 后再启用视频判定。',
    );
  }

  const ext = path.extname(meta.fileName || '').toLowerCase();
  const allowed = kind === 'audio' ? ['.wav'] : ['.mp4'];
  if (!allowed.includes(ext)) {
    throw makeError(
      415,
      'REMOTE_UNSUPPORTED_FORMAT',
      kind === 'audio' ? '远程音频接口只接受 WAV 文件。' : '远程视频接口只接受 MP4 文件。',
    );
  }

  const stat = await fs.stat(meta.path);
  if (stat.size > MAX_BYTES) {
    throw makeError(413, 'MODEL_FILE_TOO_LARGE', `模型单文件上限为 ${formatBytes(MAX_BYTES)}。`);
  }

  const body = await fs.readFile(meta.path);
  const detectedDuration = kind === 'audio' ? wavDuration(body) : null;
  const started = Date.now();

  if (kind === 'audio') {
    const data = await postBuffer(`${apiBase()}/v1/infer/audio`, body, token());
    return buildReport({
      meta,
      kind,
      duration: duration || detectedDuration,
      data,
      elapsedMs: Date.now() - started,
      startedAt: new Date(started).toISOString(),
    });
  }

  let audioPath = null;
  let audioError = null;
  try {
    audioPath = await extractAudio(meta.path);
  } catch (error) {
    audioError = `视频音轨提取失败：${error.message}`;
  }

  const videoPromise = postBuffer(`${apiBase()}/v1/infer/video`, body, token());
  const audioPromise = audioPath
    ? fs.readFile(audioPath).then((buffer) => postBuffer(`${apiBase()}/v1/infer/audio`, buffer, token()))
    : Promise.resolve(null);
  const [videoResult, audioResult] = await Promise.allSettled([videoPromise, audioPromise]);
  if (videoResult.status === 'rejected') {
    if (audioPath) await fs.unlink(audioPath).catch(() => {});
    throw videoResult.reason;
  }
  let audioData = null;
  if (audioResult.status === 'fulfilled' && audioResult.value) {
    audioData = audioResult.value;
  } else if (audioResult.status === 'rejected') {
    audioError = `视频音轨推理失败：${audioResult.reason.message}`;
  }

  const report = buildReport({
    meta,
    kind,
    duration: duration || detectedDuration,
    data: videoResult.value,
    audioData,
    audioError,
    elapsedMs: Date.now() - started,
    startedAt: new Date(started).toISOString(),
  });
  if (audioPath) {
    Object.defineProperty(report, '_audioPath', { value: audioPath, enumerable: false, configurable: true });
  }
  return report;
}

module.exports = {
  analyze,
  __test: { verdictFor, buildReport, apiBase, MAX_BYTES, TIMEOUT_MS },
};
