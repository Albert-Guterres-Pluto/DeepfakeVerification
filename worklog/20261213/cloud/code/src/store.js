'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { infer } = require('./engine');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'reports.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const DEMO_BASE = {
  total: 18420,
  today: 1284,
  forged: 5831,
  authentic: 9012,
  suspicious: 3577,
};

const SEED_DEFS = [
  { sampleId: 'face-swap', id: 'JW-20261024-A7F3', minutesAgo: 46 },
  { sampleId: 'voice-clone', id: 'JW-20261024-C21B', minutesAgo: 132 },
  { sampleId: 'real-keynote', id: 'JW-20261024-9E04', minutesAgo: 205 },
  { sampleId: 'partial-edit', id: 'JW-20261024-4D18', minutesAgo: 331 },
  { sampleId: 'ai-anchor', id: 'JW-20261024-B6A2', minutesAgo: 1440 },
  { sampleId: 'clean-podcast', id: 'JW-20261024-0F5C', minutesAgo: 1610 },
];

let db = null;
let writeQueue = Promise.resolve();
let rds = null;
let rdsCount = 0;
let rdsError = null;

function useRds() {
  return String(process.env.STORAGE_MODE || 'json').toLowerCase() === 'rds';
}

function getRds() {
  if (!rds) rds = require('./db/reportStore');
  return rds;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function seedReports() {
  const now = Date.now();
  return SEED_DEFS.map((def, index) => {
    const report = infer({
      sampleId: def.sampleId,
      name: '',
      size: 0,
      type: '',
      kind: 'video',
      mode: index % 3 === 0 ? 'deep' : 'deep',
    });
    const createdAt = new Date(now - def.minutesAgo * 60 * 1000);
    const completedAt = new Date(createdAt.getTime() + report.processingMs);
    report.id = def.id;
    report.caseNo = def.id;
    report.createdAt = createdAt.toISOString();
    report.completedAt = completedAt.toISOString();
    report.chain.signature = require('node:crypto')
      .createHash('sha256')
      .update(`${def.id}:${report.file.sha256}`)
      .digest('hex')
      .slice(0, 40);
    report.feedback = null;
    return report;
  });
}

async function ensureDb() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  await fsp.mkdir(UPLOAD_DIR, { recursive: true });
  try {
    const raw = await fsp.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.reports)) throw new Error('invalid database shape');
    db = {
      version: 1,
      createdAt: parsed.createdAt || new Date().toISOString(),
      runtimeAdded: Number(parsed.runtimeAdded) || 0,
      reports: parsed.reports,
    };
  } catch (error) {
    if (error.code !== 'ENOENT') {
      try {
        await fsp.rename(DB_FILE, `${DB_FILE}.corrupt-${Date.now()}`);
      } catch {
        /* noop */
      }
    }
    db = {
      version: 1,
      createdAt: new Date().toISOString(),
      runtimeAdded: 0,
      reports: seedReports(),
    };
    await persist();
  }
}

async function persist() {
  if (!db) return;
  const payload = JSON.stringify(db, null, 2);
  writeQueue = writeQueue.then(async () => {
    const tmp = `${DB_FILE}.tmp`;
    await fsp.writeFile(tmp, payload, 'utf8');
    await fsp.rename(tmp, DB_FILE);
  });
  return writeQueue;
}

async function init() {
  if (useRds()) {
    try {
      await getRds().init();
      rdsCount = await getRds().count();
      rdsError = null;
      console.log(`[store] RDS ready (${rdsCount} reports)`);
    } catch (error) {
      rdsError = error;
      console.error('[store] RDS init failed:', error && error.message ? error.message : error);
    }
    return module.exports;
  }
  if (!db) await ensureDb();
  return module.exports;
}

function assertReady() {
  if (useRds()) return;
  if (!db) throw new Error('store not initialized');
}

async function add(report) {
  if (useRds()) {
    const record = await getRds().add(report);
    rdsCount += 1;
    return record;
  }
  assertReady();
  const record = clone(report);
  record.feedback = null;
  db.reports.unshift(record);
  db.runtimeAdded += 1;
  if (db.reports.length > 500) db.reports.length = 500;
  await persist();
  return record;
}

async function get(id) {
  if (useRds()) return getRds().get(id);
  assertReady();
  return db.reports.find((report) => report.id === id) || null;
}

async function list(options = {}) {
  if (useRds()) return getRds().list(options);
  assertReady();
  const { verdict = 'all', query = '', limit = 50 } = options;
  const q = String(query).trim().toLowerCase();
  let rows = db.reports;
  if (verdict && verdict !== 'all') {
    rows = rows.filter((report) => report.verdict === verdict);
  }
  if (q) {
    rows = rows.filter(
      (report) =>
        report.file.name.toLowerCase().includes(q) ||
        report.id.toLowerCase().includes(q) ||
        String(report.verdictLabel).toLowerCase().includes(q),
    );
  }
  return rows.slice(0, Math.min(Number(limit) || 50, 200)).map((report) => ({
    id: report.id,
    createdAt: report.createdAt,
    file: report.file,
    verdict: report.verdict,
    verdictLabel: report.verdictLabel,
    tone: report.tone,
    risk: report.risk,
    score: report.score,
    confidence: report.confidence,
    confidencePercent: report.confidencePercent,
    processingMs: report.processingMs,
    sampleId: report.sampleId,
    isDemo: report.isDemo,
    segmentCount: report.segmentCount,
    modalities: report.modalities.map((item) => ({ id: item.id, label: item.label, value: item.value })),
  }));
}

async function remove(id) {
  if (useRds()) {
    const removed = await getRds().remove(id);
    if (removed) rdsCount = Math.max(0, rdsCount - 1);
    return removed;
  }
  assertReady();
  const index = db.reports.findIndex((report) => report.id === id);
  if (index < 0) return false;
  db.reports.splice(index, 1);
  await persist();
  return true;
}

async function feedback(id, verdict, note = '') {
  if (useRds()) return getRds().feedback(id, verdict, note);
  assertReady();
  const report = db.reports.find((item) => item.id === id);
  if (!report) return null;
  report.feedback = {
    verdict: verdict === 'incorrect' ? 'incorrect' : 'correct',
    note: String(note).slice(0, 500),
    at: new Date().toISOString(),
  };
  await persist();
  return report.feedback;
}

async function stats() {
  if (useRds()) return getRds().stats();
  assertReady();
  const userReports = db.reports.filter((report) => !report.isDemo);
  const runtime = userReports.length;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const total = DEMO_BASE.total + runtime;
  const today = DEMO_BASE.today + userReports.filter((report) => new Date(report.createdAt) >= startOfDay).length;
  const forged = DEMO_BASE.forged + userReports.filter((r) => r.verdict === 'forged').length;
  const authentic = DEMO_BASE.authentic + userReports.filter((r) => r.verdict === 'authentic').length;
  const suspicious = Math.max(0, total - forged - authentic);
  const latest = db.reports.slice(0, 5);
  return {
    total,
    today,
    forged,
    authentic,
    suspicious,
    fakeRate: Math.round((forged / total) * 1000) / 10,
    avgLatency: 2.36,
    accuracy: 98.7,
    actualReports: db.reports.length,
    demoData: true,
    weekly: [
      { day: '周一', total: 182, forged: 76 },
      { day: '周二', total: 221, forged: 91 },
      { day: '周三', total: 198, forged: 84 },
      { day: '周四', total: 264, forged: 119 },
      { day: '周五', total: 247, forged: 108 },
      { day: '周六', total: 156, forged: 61 },
      { day: '周日', total: 143, forged: 58 },
    ],
    recent: latest.map((r) => ({ id: r.id, name: r.file.name, verdict: r.verdict, tone: r.tone, at: r.createdAt })),
  };
}

function info() {
  if (useRds()) {
    return {
      driver: 'RDS for MySQL',
      host: process.env.RDS_HOST || '',
      database: process.env.RDS_DATABASE || '',
      reports: rdsCount,
      uploadDir: path.relative(process.cwd(), UPLOAD_DIR),
      ...(rdsError ? { error: String(rdsError.message || rdsError).slice(0, 300) } : {}),
    };
  }
  return {
    driver: 'JSON file (demo fallback)',
    path: path.relative(process.cwd(), DB_FILE),
    reports: db ? db.reports.length : 0,
    uploadDir: path.relative(process.cwd(), UPLOAD_DIR),
  };
}

async function cleanupUploads(maxAgeMs = 24 * 60 * 60 * 1000) {
  await fsp.mkdir(UPLOAD_DIR, { recursive: true });
  const entries = await fsp.readdir(UPLOAD_DIR, { withFileTypes: true });
  const now = Date.now();
  let removed = 0;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = path.join(UPLOAD_DIR, entry.name);
    try {
      const stat = await fsp.stat(full);
      if (now - stat.mtimeMs > maxAgeMs) {
        await fsp.unlink(full);
        removed += 1;
      }
    } catch {
      /* noop */
    }
  }
  return removed;
}

module.exports = {
  DATA_DIR,
  UPLOAD_DIR,
  DB_FILE,
  init,
  add,
  get,
  list,
  remove,
  feedback,
  stats,
  info,
  cleanupUploads,
  __test: { seedReports },
};
