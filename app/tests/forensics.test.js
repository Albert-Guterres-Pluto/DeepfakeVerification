'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { __test } = require('../src/forensics');

test('stream facts extract video/audio and offsets', () => {
  const facts = __test.streamFacts({
    format: { format_name: 'mov,mp4', duration: '10.0', size: '1000', bit_rate: '800' },
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 640, height: 360, avg_frame_rate: '30/1', duration: '10.0', start_time: '0' },
      { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2, duration: '9.5', start_time: '0.1' },
    ],
  });
  assert.equal(facts.video.codec, 'h264');
  assert.equal(facts.audio.sampleRate, 48000);
  assert.equal(facts.durationMismatch, 0.5);
  assert.equal(facts.startOffset, 0.1);
});

test('metadata risk is zero for clean mp4 facts', () => {
  const result = __test.metadataRisk({
    formatName: 'mov,mp4',
    duration: 10,
    video: { codec: 'h264' },
    durationMismatch: 0.01,
    startOffset: 0,
  }, '.mp4');
  assert.equal(result.score, 0);
});

test('temporal risk increases with window volatility', () => {
  const stable = __test.temporalRisk({
    file: { kind: 'video' },
    timeline: [{ value: 0.5 }, { value: 0.5 }, { value: 0.5 }],
  }, { startOffset: 0, durationMismatch: 0 });
  const volatile = __test.temporalRisk({
    file: { kind: 'video' },
    timeline: [{ value: 0.1 }, { value: 0.9 }, { value: 0.1 }],
  }, { startOffset: 0, durationMismatch: 0 });
  assert.ok(volatile.score > stable.score);
});
