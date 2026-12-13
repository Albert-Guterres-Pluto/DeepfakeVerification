'use strict';

try {
  // 本地开发读取 .env；线上由 systemd / 容器注入环境变量。
  require('dotenv').config();
} catch {
  /* dotenv 未安装时忽略，仍可使用进程环境变量 */
}

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { URL } = require('node:url');

const store = require('./src/store');
const { infer, buildReportHtml, MODELS, SAMPLE_DEFS, formatBytes } = require('./src/engine');
const { getCloudStatus } = require('./src/cloud');
const { checkCloudHealth } = require('./src/health');
const taskProgress = require('./src/cache/taskProgress');
const remoteInference = require('./src/inference/remote');
const obs = require('./src/obs');
const evidence = require('./src/evidence');
const forensics = require('./src/forensics');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_UPLOAD = Number(process.env.MAX_UPLOAD_BYTES || 32 * 1024 * 1024);
const STARTED_AT = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

function baseHeaders(extra = {}) {
  return {
    ...SECURITY_HEADERS,
    'X-Request-Id': crypto.randomBytes(6).toString('hex'),
    ...extra,
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(
    status,
    baseHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    }),
  );
  res.end(body);
}

function sendError(res, status, code, message) {
  sendJson(res, status, { error: { code, message }, ok: false });
}

function sendHtml(res, status, html, { report = false } = {}) {
  const headers = baseHeaders({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': 'no-store',
  });
  if (report) {
    headers['Content-Security-Policy'] =
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  }
  res.writeHead(status, headers);
  res.end(html);
}

async function readJson(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const error = new Error('请求体超过限制');
        error.statusCode = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        const error = new Error('请求体不是合法 JSON');
        error.statusCode = 400;
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function safeUploadId(value) {
  return /^up_[a-f0-9]{16}$/.test(String(value));
}

function validateMediaName(name, mime) {
  const ext = path.extname(name).toLowerCase();
  const allowed = ['.mp4', '.mov', '.avi', '.mkv', '.webm', '.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg'];
  const mimeOk = String(mime || '').startsWith('video/') || String(mime || '').startsWith('audio/');
  if (!allowed.includes(ext) && !mimeOk) return false;
  return true;
}

async function handleUpload(req, res) {
  const rawName = req.headers['x-file-name'] || '';
  let fileName = 'evidence.bin';
  try {
    fileName = decodeURIComponent(String(rawName)) || fileName;
  } catch {
    fileName = String(rawName) || fileName;
  }
  fileName = path.basename(fileName).replace(/[^\w.\-()（）\u4e00-\u9fa5 ]/g, '_').slice(0, 180);
  const mime = String(req.headers['x-file-type'] || 'application/octet-stream');
  const declared = Number(req.headers['content-length'] || 0);

  if (!validateMediaName(fileName, mime)) {
    return sendError(res, 415, 'UNSUPPORTED_MEDIA', '仅支持常见音频 / 视频格式（MP4、MOV、AVI、MKV、MP3、WAV 等）。');
  }
  if (declared > MAX_UPLOAD) {
    return sendError(res, 413, 'FILE_TOO_LARGE', `单个文件不能超过 ${formatBytes(MAX_UPLOAD)}。`);
  }

  const uploadId = `up_${crypto.randomBytes(8).toString('hex')}`;
  const ext = path.extname(fileName).toLowerCase().slice(0, 8);
  const target = path.join(store.UPLOAD_DIR, `${uploadId}${ext}`);
  const hash = crypto.createHash('sha256');
  let size = 0;

  const meter = new Transform({
    transform(chunk, _encoding, callback) {
      size += chunk.length;
      hash.update(chunk);
      if (size > MAX_UPLOAD) {
        callback(Object.assign(new Error('文件超过大小限制'), { statusCode: 413 }));
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(req, meter, fs.createWriteStream(target, { flags: 'wx' }));
    const sha256 = hash.digest('hex');
    let stored = null;
    if (obs.configured()) {
      stored = await obs.putEvidence({
        localPath: target,
        uploadId,
        ext,
        contentType: mime,
      });
    }
    const record = {
      id: uploadId,
      fileName,
      mime,
      size,
      sha256,
      ext,
      path: target,
      objectKey: stored ? stored.key : null,
      objectUrl: stored ? stored.url : null,
      storage: stored ? 'obs' : 'local',
      createdAt: new Date().toISOString(),
    };
    await fsp.writeFile(path.join(store.UPLOAD_DIR, `${uploadId}.json`), JSON.stringify(record, null, 2), 'utf8');
    return sendJson(res, 201, {
      ok: true,
      upload: {
        id: uploadId,
        fileName,
        size,
        sizeLabel: formatBytes(size),
        mime,
        sha256,
        storage: record.storage,
        objectKey: record.objectKey,
        objectUrl: record.objectUrl,
        storedAt: record.objectUrl || `local://verispect-uploads/${uploadId}${ext}`,
      },
    });
  } catch (error) {
    try {
      await fsp.unlink(target);
    } catch {
      /* noop */
    }
    if (error.statusCode === 413) return sendError(res, 413, 'FILE_TOO_LARGE', '文件超过大小限制。');
    throw error;
  }
}

async function handleAnalyze(req, res) {
  const body = await readJson(req);
  const mode = body.mode === 'fast' ? 'fast' : 'deep';
  let meta = null;

  if (body.uploadId) {
    if (!safeUploadId(body.uploadId)) {
      return sendError(res, 400, 'BAD_UPLOAD_ID', '上传标识格式不正确。');
    }
    try {
      const raw = await fsp.readFile(path.join(store.UPLOAD_DIR, `${body.uploadId}.json`), 'utf8');
      meta = JSON.parse(raw);
    } catch {
      return sendError(res, 404, 'UPLOAD_NOT_FOUND', '上传文件不存在或已过期，请重新上传。');
    }
  } else if (body.sampleId) {
    if (!SAMPLE_DEFS[body.sampleId]) {
      return sendError(res, 400, 'UNKNOWN_SAMPLE', '未知的演示样本。');
    }
  } else {
    return sendError(res, 400, 'MISSING_EVIDENCE', '请先上传检材或选择一个演示样本。');
  }

  const inferenceMode = String(process.env.INFERENCE_MODE || 'mock').toLowerCase();
  if (inferenceMode === 'remote' && !meta) {
    return sendError(
      res,
      400,
      'REMOTE_REQUIRES_FILE',
      '远程模型模式必须上传 WAV / MP4 文件；演示样本只用于 Mock 模式。',
    );
  }

  const taskId = `task_${crypto.randomBytes(6).toString('hex')}`;
  const sample = body.sampleId ? SAMPLE_DEFS[body.sampleId] : null;
  const evidenceName = meta ? meta.fileName : sample ? sample.name : '未命名检材';
  const evidenceKind =
    meta && String(meta.mime || '').startsWith('audio/')
      ? 'audio'
      : body.kind === 'audio' || (sample && sample.kind === 'audio')
        ? 'audio'
        : 'video';

  await taskProgress.create({
    id: taskId,
    fileName: evidenceName,
    kind: evidenceKind,
  });

  try {
    await taskProgress.update(taskId, {
      stage: 'decode',
      stageLabel: '媒体解封装',
      percent: 15,
    });

    await taskProgress.update(taskId, {
      stage: 'inference',
      stageLabel: inferenceMode === 'remote' ? '远程模型推理' : '多模态推理',
      percent: 55,
    });

    const report =
      inferenceMode === 'remote'
        ? await remoteInference.analyze({
            meta,
            kind: evidenceKind,
            duration: Number(body.duration) || null,
          })
        : infer({
            name: meta ? meta.fileName : '',
            size: meta ? meta.size : 0,
            type: meta ? meta.mime : '',
            kind: evidenceKind,
            sha256: meta ? meta.sha256 : null,
            objectUrl: meta ? meta.objectUrl || null : null,
            sampleId: body.sampleId || null,
            mode,
            duration: Number(body.duration) || null,
            width: Number(body.width) || null,
            height: Number(body.height) || null,
          });

    const audioEvidencePath = report._audioPath || null;
    await forensics.enrich(report, meta);
    await evidence.attach(report, meta, audioEvidencePath);
    if (audioEvidencePath) {
      await fsp.unlink(audioEvidencePath).catch(() => {});
      delete report._audioPath;
    }
    await store.add(report);
    await taskProgress.update(taskId, {
      stage: 'fusion',
      stageLabel: '证据融合',
      percent: 82,
    });

    await taskProgress.update(taskId, {
      stage: 'sign',
      stageLabel: '报告签发',
      percent: 95,
    });
    await taskProgress.complete(taskId, report.id);

    console.log(
      `[analyze] ${taskId} ${report.id} ${report.file.kind} ${report.file.name} → ${report.verdict} (${report.confidencePercent}%) mode=${inferenceMode}`,
    );
    return sendJson(res, 201, {
      ok: true,
      taskId,
      task: await taskProgress.get(taskId),
      report,
      demo: {
        mode: process.env.HUAWEI_CLOUD_MODE || 'demo',
        note: report.isDemo
          ? '演示样本由本地演示推理器生成，结果仅用于产品流程展示。'
          : '真实远程模型结果；阈值/校准状态详见报告中的 calibration 字段。',
      },
    });
  } catch (error) {
    await taskProgress.fail(taskId, error);
    if (error.statusCode) {
      return sendError(
        res,
        error.statusCode,
        error.code || 'INFERENCE_ERROR',
        error.message || '模型推理失败。',
      );
    }
    throw error;
  }
}

function summarizeSamples() {
  return Object.values(SAMPLE_DEFS).map((sample) => ({
    id: sample.id,
    label: sample.label,
    name: sample.name,
    kind: sample.kind,
    duration: sample.duration,
    size: sample.size,
    sizeLabel: formatBytes(sample.size),
    verdict: sample.score >= 0.7 ? 'forged' : sample.score >= 0.35 ? 'suspicious' : 'authentic',
    score: sample.score,
  }));
}

async function routeApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, baseHeaders({ Allow: 'GET,POST,DELETE,OPTIONS' }));
    res.end();
    return true;
  }

  if (pathname === '/api/health' && method === 'GET') {
    const cloud = getCloudStatus();
    const health = await checkCloudHealth();
    const degraded = health.overall === 'degraded';
    sendJson(res, degraded ? 503 : 200, {
      ok: !degraded,
      status: degraded ? 'degraded' : 'ok',
      service: 'verispect-web',
      version: '1.0.0',
      mode: cloud.mode,
      region: cloud.region,
      regionLabel: cloud.regionLabel,
      uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
      storage: store.info(),
      models: MODELS,
      services: cloud.services,
      checks: {
        api: 'ok',
        rds: health.rds.status,
        redis: health.redis.status,
        obs: health.obs ? health.obs.status : 'not_configured',
        inference:
          String(process.env.INFERENCE_MODE || '').toLowerCase() === 'remote'
            ? 'remote'
            : cloud.health.inference,
      },
      health,
      now: new Date().toISOString(),
    });
    return true;
  }

  if (pathname === '/api/stats' && method === 'GET') {
    const data = await store.stats();
    sendJson(res, 200, { ok: true, stats: data });
    return true;
  }

  if (pathname === '/api/samples' && method === 'GET') {
    sendJson(res, 200, { ok: true, samples: summarizeSamples() });
    return true;
  }

  if (pathname === '/api/models' && method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      models: [
        {
          ...MODELS.vision,
          task: '换脸 / 数字人 / 局部重绘',
          auc: 0.991,
          accuracy: 98.7,
          eer: 1.4,
          latency: 1.12,
          status: 'online',
          color: 'cyan',
        },
        {
          ...MODELS.audio,
          task: '语音克隆 / 拼接 / 声码器伪影',
          auc: 0.984,
          accuracy: 97.9,
          eer: 2.1,
          latency: 0.64,
          status: 'online',
          color: 'blue',
        },
        {
          ...MODELS.fusion,
          task: '跨模态证据对齐与融合决策',
          auc: 0.996,
          accuracy: 99.1,
          eer: 0.9,
          latency: 0.21,
          status: 'online',
          color: 'amber',
        },
      ],
    });
    return true;
  }

  if (pathname === '/api/upload' && method === 'POST') {
    await handleUpload(req, res);
    return true;
  }

  if (pathname === '/api/analyze' && method === 'POST') {
    await handleAnalyze(req, res);
    return true;
  }

  const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
  if (taskMatch && method === 'GET') {
    const task = await taskProgress.get(decodeURIComponent(taskMatch[1]));
    if (!task) return sendError(res, 404, 'TASK_NOT_FOUND', '任务不存在或已过期。'), true;
    sendJson(res, 200, { ok: true, task });
    return true;
  }

  if (pathname === '/api/reports' && method === 'GET') {
    const rows = await store.list({
      verdict: searchParams.get('verdict') || 'all',
      query: searchParams.get('q') || '',
      limit: searchParams.get('limit') || 50,
    });
    sendJson(res, 200, { ok: true, reports: rows, total: rows.length });
    return true;
  }

  const reportMatch = pathname.match(/^\/api\/reports\/([^/]+)$/);
  if (reportMatch && method === 'GET') {
    const report = await store.get(decodeURIComponent(reportMatch[1]));
    if (!report) return sendError(res, 404, 'REPORT_NOT_FOUND', '报告不存在或已过期。'), true;
    sendJson(res, 200, { ok: true, report });
    return true;
  }

  if (reportMatch && method === 'DELETE') {
    const removed = await store.remove(decodeURIComponent(reportMatch[1]));
    if (!removed) return sendError(res, 404, 'REPORT_NOT_FOUND', '报告不存在。'), true;
    sendJson(res, 200, { ok: true });
    return true;
  }

  const reportHtmlMatch = pathname.match(/^\/api\/reports\/([^/]+)\/report$/);
  if (reportHtmlMatch && method === 'GET') {
    const report = await store.get(decodeURIComponent(reportHtmlMatch[1]));
    if (!report) return sendError(res, 404, 'REPORT_NOT_FOUND', '报告不存在或已过期。'), true;
    sendHtml(res, 200, buildReportHtml(report), { report: true });
    return true;
  }

  const reportExportMatch = pathname.match(/^\/api\/reports\/([^/]+)\/export$/);
  if (reportExportMatch && method === 'GET') {
    const report = await store.get(decodeURIComponent(reportExportMatch[1]));
    if (!report) return sendError(res, 404, 'REPORT_NOT_FOUND', '报告不存在或已过期。'), true;
    const body = JSON.stringify(
      {
        schema: 'verispect.report/v1',
        generatedAt: new Date().toISOString(),
        report,
      },
      null,
      2,
    );
    res.writeHead(
      200,
      baseHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="verispect-${report.id}.json"`,
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store',
      }),
    );
    res.end(body);
    return true;
  }

  const feedbackMatch = pathname.match(/^\/api\/reports\/([^/]+)\/feedback$/);
  if (feedbackMatch && method === 'POST') {
    const body = await readJson(req, 64 * 1024);
    const feedback = await store.feedback(
      decodeURIComponent(feedbackMatch[1]),
      body.verdict,
      body.note || '',
    );
    if (!feedback) return sendError(res, 404, 'REPORT_NOT_FOUND', '报告不存在。'), true;
    sendJson(res, 200, { ok: true, feedback });
    return true;
  }

  return false;
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', '方法不被允许。'), true;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return sendError(res, 400, 'BAD_PATH', '路径编码不正确。'), true;
  }
  if (pathname === '/') pathname = '/index.html';
  const resolved = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!resolved.startsWith(`${PUBLIC_DIR}${path.sep}`) && resolved !== PUBLIC_DIR) {
    return sendError(res, 403, 'FORBIDDEN', '禁止访问。'), true;
  }

  let stat;
  try {
    stat = await fsp.stat(resolved);
  } catch {
    if (!path.extname(pathname)) {
      return serveFile(req, res, path.join(PUBLIC_DIR, 'index.html'), true);
    }
    return sendError(res, 404, 'NOT_FOUND', '资源不存在。'), true;
  }
  if (stat.isDirectory()) {
    return serveFile(req, res, path.join(resolved, 'index.html'), false);
  }
  return serveFile(req, res, resolved, false, stat);
}

async function serveFile(req, res, filePath, spaFallback = false, stat = null) {
  let info = stat;
  if (!info) {
    try {
      info = await fsp.stat(filePath);
    } catch {
      return sendError(res, 404, 'NOT_FOUND', '资源不存在。');
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const etag = `W/"${info.size.toString(16)}-${Math.round(info.mtimeMs).toString(16)}"`;
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, baseHeaders({ ETag: etag, 'Cache-Control': 'public, max-age=3600' }));
    res.end();
    return true;
  }

  const isHtml = ext === '.html';
  const headers = baseHeaders({
    'Content-Type': type,
    'Content-Length': info.size,
    'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=3600',
    ETag: etag,
  });
  if (spaFallback) headers['X-SPA-Fallback'] = '1';

  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(filePath)
    .on('error', () => {
      if (!res.headersSent) sendError(res, 500, 'READ_ERROR', '读取资源失败。');
      else res.destroy();
    })
    .pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    sendError(res, 400, 'BAD_REQUEST', '请求地址不合法。');
    return;
  }

  res.on('finish', () => {
    if (!url.pathname.startsWith('/api/health')) {
      console.log(`[${res.statusCode}] ${req.method} ${url.pathname} ${Date.now() - started}ms`);
    }
  });

  try {
    if (url.pathname.startsWith('/api/')) {
      const handled = await routeApi(req, res, url);
      if (!handled) sendError(res, 404, 'API_NOT_FOUND', '接口不存在。');
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    console.error('[server]', error);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const status = Number(error.statusCode) || 500;
    sendError(res, status, status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR', status === 500 ? '服务暂时不可用，请稍后重试。' : error.message);
  }
});

server.on('clientError', (error, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

async function start() {
  await store.init();
  const cleaned = await store.cleanupUploads();
  if (cleaned) console.log(`[startup] cleaned ${cleaned} expired upload(s)`);
  server.listen(PORT, HOST, () => {
    const cloud = getCloudStatus();
    console.log('');
    console.log('  鉴微 VeriSpect · 多模态音视频伪造鉴别平台');
    console.log(`  Local:   http://127.0.0.1:${PORT}`);
    console.log(`  Mode:    ${cloud.mode} · ${cloud.region}`);
    console.log(`  Store:   ${store.info().driver} (${store.info().reports} reports)`);
    console.log('');
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('[fatal]', error);
    process.exitCode = 1;
  });
}

function shutdown(signal) {
  console.log(`\n[shutdown] ${signal}`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = { server, start };
