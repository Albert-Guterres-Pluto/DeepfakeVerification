'use strict';

const { execFile } = require('node:child_process');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const EVIDENCE_ROOT = path.join(ROOT, 'public', 'evidence');
let ffmpegChecked = false;
let ffmpegAvailable = false;

function runFfmpeg(args, timeout = 30000) {
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { timeout, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error((stderr || error.message || 'ffmpeg failed').toString().slice(0, 300)));
        return;
      }
      resolve();
    });
  });
}

async function hasFfmpeg() {
  if (ffmpegChecked) return ffmpegAvailable;
  ffmpegChecked = true;
  try {
    await runFfmpeg(['-version'], 5000);
    ffmpegAvailable = true;
  } catch {
    ffmpegAvailable = false;
  }
  return ffmpegAvailable;
}

function safeDuration(report) {
  const value = Number(report && report.file && report.file.duration);
  if (Number.isFinite(value) && value > 0) return value;
  const timeline = (report && report.timeline) || [];
  const last = timeline.length ? Number(timeline[timeline.length - 1].t) : 0;
  return Number.isFinite(last) && last > 0 ? last : 0;
}

function frameTimes(report) {
  const segments = (report && report.segments) || [];
  if (segments.length) {
    return segments.slice(0, 3).map((segment) => {
      const start = Number(segment.start) || 0;
      const end = Number(segment.end) || start;
      return Math.max(0, (start + end) / 2);
    });
  }
  const duration = safeDuration(report);
  if (!duration) return [];
  return [0.25, 0.5, 0.75].map((ratio) => duration * ratio);
}

async function attach(report, meta, audioPath) {
  if (!report || !meta || !meta.path || !fs.existsSync(meta.path)) return report;
  if (!(await hasFfmpeg())) {
    report.evidence = report.evidence || {};
    report.evidence.generator = 'unavailable';
    report.evidence.notes = [...(report.evidence.notes || []), '服务器未安装 ffmpeg，未生成关键帧/频谱图'];
    return report;
  }

  const outputDir = path.join(EVIDENCE_ROOT, report.id);
  await fsp.mkdir(outputDir, { recursive: true });

  try {
    if (report.file.kind === 'audio') {
      await attachSpectrum(report, meta.path, outputDir, '检材音频频谱图');
    } else {
      const times = frameTimes(report);
      const frames = [];
      for (let index = 0; index < times.length; index += 1) {
        const name = `frame-${index + 1}.jpg`;
        await runFfmpeg([
          '-y',
          '-ss', String(times[index].toFixed(3)),
          '-i', meta.path,
          '-frames:v', '1',
          '-vf', 'scale=640:-1',
          '-q:v', '3',
          path.join(outputDir, name),
        ], 30000);
        frames.push({
          index: index + 1,
          time: Number(times[index].toFixed(2)),
          image: `/evidence/${report.id}/${name}`,
          heat: report.segments && report.segments[index] ? Number(report.segments[index].score) : null,
          label: report.segments && report.segments[index] ? report.segments[index].label : '检材关键帧',
        });
      }
      report.evidence = report.evidence || {};
      report.evidence.frames = frames;
      report.evidence.notes = [...(report.evidence.notes || []), `真实检材抽帧 ${frames.length} 张`];
      if (audioPath && fs.existsSync(audioPath)) {
        await attachSpectrum(report, audioPath, outputDir, '视频音轨频谱图');
      }
    }
    report.evidence.generator = 'ffmpeg';
  } catch (error) {
    report.evidence = report.evidence || {};
    report.evidence.generator = 'failed';
    report.evidence.notes = [...(report.evidence.notes || []), `证据图生成失败：${error.message}`];
  }
  return report;
}

async function attachSpectrum(report, inputPath, outputDir, note) {
  const name = 'spectrum.png';
  await runFfmpeg([
    '-y',
    '-i', inputPath,
    '-lavfi', 'showspectrumpic=s=900x320:legend=disabled',
    '-frames:v', '1',
    path.join(outputDir, name),
  ], 45000);
  report.evidence = report.evidence || {};
  report.evidence.spectrogram = {
    ...(report.evidence.spectrogram || {}),
    image: `/evidence/${report.id}/${name}`,
    hotStart: 0,
    hotEnd: 0,
    note,
  };
}

module.exports = { attach, __test: { frameTimes, safeDuration } };
