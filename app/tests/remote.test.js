'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.VIDEO_FAKE_THRESHOLD = '1';
process.env.VIDEO_REAL_THRESHOLD = '4';

const { __test } = require('../src/inference/remote');

const meta = {
  fileName: 'sample.mp4',
  size: 1024,
  mime: 'video/mp4',
  sha256: 'a'.repeat(64),
};

function videoData(score, windows = [{ start_seconds: 0, end_seconds: 6, score }]) {
  return { score, model_id: 'D3/XCLIP-16', model_version: 'patch-temporal-v2', windows };
}

test('video combined report keeps audio and video', () => {
  const report = __test.buildReport({
    meta,
    kind: 'video',
    duration: 0,
    data: videoData(0.8),
    audioData: { score: 0.95, model_id: 'wav2vec', windows: [{ start_seconds: 0, end_seconds: 6, score: 0.95 }] },
    audioError: null,
    elapsedMs: 100,
    startedAt: new Date().toISOString(),
  });
  assert.equal(report.isDemo, false);
  assert.equal(report.modalities.length, 2);
  assert.equal(report.modalities.some((item) => item.id === 'audio'), true);
  assert.equal(report.audio.verdict, 'forged');
});

test('video-only high D3 is suspicious, not authentic', () => {
  const report = __test.buildReport({
    meta,
    kind: 'video',
    duration: 0,
    data: videoData(3.9),
    audioData: null,
    audioError: 'no audio track',
    elapsedMs: 100,
    startedAt: new Date().toISOString(),
  });
  assert.equal(report.verdict, 'suspicious');
  assert.equal(report.fakeProbability, 50);
  assert.equal(report.audio, null);
});

test('audio high score is forged', () => {
  const report = __test.buildReport({
    meta: { ...meta, fileName: 'sample.wav', mime: 'audio/wav' },
    kind: 'audio',
    duration: 6,
    data: { score: 0.95, model_id: 'wav2vec', windows: [{ start_seconds: 0, end_seconds: 6, score: 0.95 }] },
    elapsedMs: 100,
    startedAt: new Date().toISOString(),
  });
  assert.equal(report.verdict, 'forged');
  assert.equal(report.timeline.length, 1);
});

test('audio threshold boundaries map to 0.1 / 0.5 / 0.9 risk', () => {
  const make = (score) => __test.buildReport({
    meta: { ...meta, fileName: 'sample.wav', mime: 'audio/wav' },
    kind: 'audio',
    duration: 6,
    data: { score, model_id: 'wav2vec', windows: [{ start_seconds: 0, end_seconds: 6, score }] },
    elapsedMs: 100,
    startedAt: new Date().toISOString(),
  });
  assert.equal(make(0.34).fakeProbability, 10);
  assert.equal(make(0.35).fakeProbability, 50);
  assert.equal(make(0.69).fakeProbability, 50);
  assert.equal(make(0.70).fakeProbability, 90);
});

test('video threshold boundaries map to 0.9 / 0.5 / 0.1 risk', () => {
  const make = (score) => __test.buildReport({
    meta,
    kind: 'video',
    duration: 6,
    data: videoData(score),
    audioData: null,
    audioError: 'no audio',
    elapsedMs: 100,
    startedAt: new Date().toISOString(),
  });
  assert.equal(make(1.0).fakeProbability, 90);
  assert.equal(make(1.01).fakeProbability, 50);
  assert.equal(make(3.99).fakeProbability, 50);
  assert.equal(make(4.0).fakeProbability, 10);
});

test('model risk fields are preserved on audio report and windows', () => {
  const report = __test.buildReport({
    meta: { ...meta, fileName: 'sample.wav', mime: 'audio/wav' },
    kind: 'audio',
    duration: 6,
    data: {
      score: 0.2,
      risk_level: 'medium',
      risk_score: 0.5,
      model_id: 'wav2vec',
      windows: [{ start_seconds: 0, end_seconds: 6, score: 0.2, risk_level: 'medium', risk_score: 0.5 }],
    },
    elapsedMs: 100,
    startedAt: new Date().toISOString(),
  });
  assert.equal(report.riskLevel, 'low');
  assert.equal(report.riskScore, 0.1);
  assert.equal(report.risk_level, 'low');
  assert.equal(report.risk_score, 0.1);
  assert.equal(report.modelRiskScore, 0.5);
  assert.equal(report.modelRiskLevel, 'medium');
  assert.equal(report.timeline[0].riskScore, 0.1);
  assert.equal(report.timeline[0].risk_level, 'low');
  assert.equal(report.timeline[0].modelRiskScore, 0.5);
});
