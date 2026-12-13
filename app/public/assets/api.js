/* BFF API adapter for the frontend. Same-origin only; never talks to the model directly. */
(function () {
  'use strict';

  async function request(url, options) {
    var res = await fetch(url, options || {});
    var text = await res.text();
    var data = null;
    try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
    if (!res.ok) {
      var message = (data && data.error && (data.error.message || data.error.code)) || ("HTTP " + res.status);
      var err = new Error(message);
      err.status = res.status;
      err.code = data && data.error && data.error.code;
      throw err;
    }
    return data;
  }

  async function health() {
    return request('/api/health?ts=' + Date.now(), { cache: 'no-store' });
  }

  async function upload(file) {
    var type = file.type || 'application/octet-stream';
    var data = await request('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': type,
        'x-file-name': encodeURIComponent(file.name),
        'x-file-type': type
      },
      body: file
    });
    return data.upload;
  }

  async function analyze(opts) {
    var payload = {
      uploadId: opts.uploadId || undefined,
      sampleId: opts.sampleId || undefined,
      kind: opts.kind || undefined,
      mode: opts.mode === 'quick' ? 'fast' : 'deep'
    };
    return request('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  }

  function levelFor(verdict) {
    if (verdict === 'forged') return 'DANGER';
    if (verdict === 'suspicious') return 'CAUTION';
    if (verdict === 'authentic') return 'SAFE';
    return '未判定';
  }

  function cleanText(value) {
    return String(value == null ? "" : value)
      .replace(/待\s*A\s*正式校准/g, "待正式校准")
      .replace(/A\s*正式校准/g, "正式校准")
      .replace(/由\s*A\s*校准/g, "由模型侧校准");
  }

  function caseFromReport(report) {
    if (!report) return null;
    var copy = JSON.parse(JSON.stringify(report));
    copy.calibrationNote = cleanText(copy.calibrationNote);
    copy.summary = cleanText(copy.summary);
    copy.action = cleanText(copy.action);
    if (Array.isArray(copy.reasons)) {
      copy.reasons = copy.reasons.map(function (item) {
        return Object.assign({}, item, {
          detail: cleanText(item.detail),
          title: cleanText(item.title)
        });
      });
    }
    if (Array.isArray(copy.checks)) {
      copy.checks = copy.checks.map(function (item) {
        return Object.assign({}, item, { value: cleanText(item.value) });
      });
    }
    var level = levelFor(copy.verdict);
    var fake = Number(copy.fakeProbability);
    if (!isFinite(fake)) fake = Math.round((Number(copy.score) || 0) * 1000) / 10;
    copy.level = level;
    copy.fakeProbability = fake;
    copy.caseNo = copy.caseNo || copy.id;
    var chainInference = (copy.chain && copy.chain.inference) || "";
    var modelNames = copy.models ? Object.keys(copy.models).map(function (k) {
      var m = copy.models[k] || {};
      return (m.id || "") + " " + (m.name || "");
    }).join(" ") : "";
    if (/demo-engine|本地演示推理/i.test(chainInference) || /VisionForge|AudioShield|ChronoFusion/i.test(modelNames)) {
      copy.isDemo = true;
    }
    copy.verdictShort = copy.verdictShort || (copy.verdict === 'forged' ? '伪造' : copy.verdict === 'authentic' ? '真实' : '疑似');
    copy.verdictLabel = copy.verdictLabel || (copy.verdict === 'forged' ? '高度疑似伪造' : copy.verdict === 'authentic' ? '未发现伪造迹象' : '疑似伪造');
    copy.risk = copy.risk || (level === 'DANGER' ? '高风险' : level === 'SAFE' ? '低风险' : '待评估');
    copy.action = copy.action || (level === 'DANGER' ? '建议立即下架或拦截该内容，并保全原始文件。' : '建议结合原始文件人工复核。');
    copy.summary = copy.summary || '暂无摘要。';
    return copy;
  }

  function reportId(report) {
    return (report && (report.id || report.caseNo)) || '';
  }

  function recordFromReport(report) {
    var doc = caseFromReport(report);
    if (!doc) return null;
    var d = doc.createdAt ? new Date(doc.createdAt) : new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return {
      caseNo: doc.caseNo,
      reportId: reportId(doc),
      file: doc.file && doc.file.name ? doc.file.name : '未知检材',
      key: reportId(doc),
      level: doc.level,
      label: doc.verdictLabel,
      score: doc.fakeProbability,
      mode: doc.file && doc.file.kind === 'video' ? '音视频' : '音频',
      at: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
    };
  }

  function rowsFromReports(reports) {
    return (reports || []).map(function (r) {
      var level = levelFor(r.verdict);
      var d = r.createdAt ? new Date(r.createdAt) : new Date();
      var p = function (n) { return String(n).padStart(2, '0'); };
      return {
        caseNo: r.id,
        reportId: r.id,
        file: r.file && r.file.name ? r.file.name : '未知检材',
        key: r.id,
        level: level,
        label: r.verdictLabel || '',
        score: r.confidencePercent || 0,
        mode: r.file && r.file.kind === 'video' ? '音视频' : '音频',
        at: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
      };
    });
  }

  async function reports(limit) {
    var data = await request('/api/reports?limit=' + encodeURIComponent(limit || 50));
    return data.reports || [];
  }

  async function report(id) {
    var data = await request('/api/reports/' + encodeURIComponent(id));
    return data.report;
  }

  function saveReport(doc) {
    try {
      if (!doc || !doc.id) return;
      sessionStorage.setItem('dfv.report.' + doc.id, JSON.stringify(doc));
      sessionStorage.setItem('dfv.lastReport', doc.id);
    } catch (e) { /* ignore */ }
  }

  function savedReport(id) {
    try {
      var raw = sessionStorage.getItem('dfv.report.' + id);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function lastReportId() {
    try { return sessionStorage.getItem('dfv.lastReport') || ''; } catch (e) { return ''; }
  }

  function exportUrl(id) {
    return '/api/reports/' + encodeURIComponent(id) + '/export';
  }

  function feedback(id, verdict, note) {
    return request('/api/reports/' + encodeURIComponent(id) + '/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verdict: verdict || 'forged', note: note || '' })
    });
  }

  window.API = {
    health: health,
    upload: upload,
    analyze: analyze,
    reports: reports,
    report: report,
    caseFromReport: caseFromReport,
    recordFromReport: recordFromReport,
    rowsFromReports: rowsFromReports,
    saveReport: saveReport,
    savedReport: savedReport,
    lastReportId: lastReportId,
    exportUrl: exportUrl,
    feedback: feedback,
    levelFor: levelFor
  };
  window.CASEFromReport = caseFromReport;
})();
