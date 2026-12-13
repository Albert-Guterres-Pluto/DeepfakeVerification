'use strict';

const { query, transaction } = require('./mysql');

function toSqlDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace('T', ' ').replace('Z', '');
}

function asNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function safeJson(value) {
  try {
    return typeof value === 'string' ? JSON.parse(value) : value;
  } catch {
    return null;
  }
}

async function init() {
  await query('SELECT COUNT(*) AS count FROM analysis_report');
}

async function add(report) {
  const record = JSON.parse(JSON.stringify(report));
  record.feedback = null;

  await transaction(async (connection) => {
    await connection.execute(
      `INSERT INTO analysis_task
        (id, file_name, file_size, file_type, kind, sha256, status, mode,
         sample_id, is_demo, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, 'succeeded', ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.file.name,
        record.file.size,
        record.file.type,
        record.file.kind,
        record.file.sha256,
        record.mode,
        record.sampleId || null,
        record.isDemo ? 1 : 0,
        toSqlDate(record.createdAt),
        toSqlDate(record.completedAt),
      ],
    );

    await connection.execute(
      `INSERT INTO analysis_report
        (id, task_id, verdict, verdict_label, tone, risk, score, confidence,
         summary, report_json, processing_ms, model_versions, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.id,
        record.verdict,
        record.verdictLabel,
        record.tone,
        record.risk,
        asNumber(record.score),
        asNumber(record.confidence),
        record.summary,
        JSON.stringify(record),
        asNumber(record.processingMs),
        JSON.stringify(record.models || {}),
        toSqlDate(record.createdAt),
      ],
    );

    for (const item of record.modalities || []) {
      await connection.execute(
        `INSERT INTO modality_score
          (report_id, modality, label, score, weight, note, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          item.id,
          item.label,
          asNumber(item.score),
          asNumber(item.weight),
          item.note || '',
          item.status || 'safe',
        ],
      );
    }

    for (const segment of record.segments || []) {
      await connection.execute(
        `INSERT INTO evidence_segment
          (report_id, segment_id, start_sec, end_sec, label, score, color)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          segment.id || '',
          asNumber(segment.start),
          asNumber(segment.end),
          segment.label || '',
          asNumber(segment.score),
          segment.color || 'warn',
        ],
      );
    }
  });

  return record;
}

async function get(id) {
  const rows = await query(
    `SELECT report_json
       FROM analysis_report
      WHERE id = ?
      LIMIT 1`,
    [id],
  );
  const report = rows[0] ? safeJson(rows[0].report_json) : null;
  if (!report) return null;

  const feedbackRows = await query(
    `SELECT verdict, note, created_at
       FROM feedback
      WHERE report_id = ?
      ORDER BY created_at DESC
      LIMIT 1`,
    [id],
  );
  report.feedback = feedbackRows[0]
    ? {
        verdict: feedbackRows[0].verdict,
        note: feedbackRows[0].note,
        at: feedbackRows[0].created_at,
      }
    : null;
  return report;
}

async function list({ verdict = 'all', query: text = '', limit = 50 } = {}) {
  const conditions = [];
  const params = [];

  if (verdict && verdict !== 'all') {
    conditions.push('r.verdict = ?');
    params.push(verdict);
  }
  if (text) {
    conditions.push('(t.file_name LIKE ? OR r.id LIKE ?)');
    params.push(`%${text}%`, `%${text}%`);
  }

  const max = Math.min(Number(limit) || 50, 200);
  const rows = await query(
    `SELECT r.report_json
       FROM analysis_report r
       JOIN analysis_task t ON t.id = r.task_id
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY r.created_at DESC
      LIMIT ${max}`,
    params,
  );

  return rows
    .map((row) => safeJson(row.report_json))
    .filter(Boolean)
    .map((report) => ({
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
      modalities: (report.modalities || []).map((item) => ({
        id: item.id,
        label: item.label,
        value: item.value,
      })),
    }));
}

async function remove(id) {
  return transaction(async (connection) => {
    const [rows] = await connection.execute(
      'SELECT id FROM analysis_report WHERE id = ? LIMIT 1',
      [id],
    );
    if (!rows.length) return false;

    await connection.execute('DELETE FROM feedback WHERE report_id = ?', [id]);
    await connection.execute('DELETE FROM evidence_segment WHERE report_id = ?', [id]);
    await connection.execute('DELETE FROM modality_score WHERE report_id = ?', [id]);
    await connection.execute('DELETE FROM analysis_report WHERE id = ?', [id]);
    await connection.execute('DELETE FROM analysis_task WHERE id = ?', [id]);
    return true;
  });
}

async function feedback(id, verdict, note = '') {
  const rows = await query('SELECT id FROM analysis_report WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) return null;

  const value = verdict === 'incorrect' ? 'incorrect' : 'correct';
  await query(
    `INSERT INTO feedback (report_id, verdict, note)
     VALUES (?, ?, ?)`,
    [id, value, String(note).slice(0, 500)],
  );

  return {
    verdict: value,
    note: String(note).slice(0, 500),
    at: new Date().toISOString(),
  };
}

async function count() {
  const rows = await query('SELECT COUNT(*) AS count FROM analysis_report');
  return asNumber(rows[0] && rows[0].count);
}

async function stats() {
  const rows = await query(
    `SELECT
       COUNT(*) AS total,
       SUM(verdict = 'forged') AS forged,
       SUM(verdict = 'authentic') AS authentic,
       SUM(verdict = 'suspicious') AS suspicious,
       AVG(processing_ms) AS avg_latency,
       SUM(DATE(created_at) = CURDATE()) AS today
     FROM analysis_report`,
  );
  const row = rows[0] || {};
  const total = asNumber(row.total);
  const forged = asNumber(row.forged);
  const authentic = asNumber(row.authentic);
  const suspicious = asNumber(row.suspicious);
  const latestRows = await query(
    `SELECT report_json FROM analysis_report ORDER BY created_at DESC LIMIT 5`,
  );
  const latest = latestRows.map((item) => safeJson(item.report_json)).filter(Boolean);

  return {
    total,
    today: asNumber(row.today),
    forged,
    authentic,
    suspicious,
    fakeRate: total ? Math.round((forged / total) * 1000) / 10 : 0,
    avgLatency: Math.round(asNumber(row.avg_latency)) / 1000,
    accuracy: null,
    actualReports: total,
    demoData: false,
    weekly: [],
    recent: latest.map((report) => ({
      id: report.id,
      name: report.file && report.file.name,
      verdict: report.verdict,
      tone: report.tone,
      at: report.createdAt,
    })),
  };
}

module.exports = {
  init,
  add,
  get,
  list,
  remove,
  feedback,
  stats,
  count,
};
