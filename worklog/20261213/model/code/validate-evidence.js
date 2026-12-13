'use strict';

const base = process.argv[2] || 'http://127.0.0.1:8080';
const reportId = process.argv[3];
if (!reportId) {
  console.error('usage: node scripts/validate-evidence.js <base-url> <report-id>');
  process.exit(2);
}

(async () => {
  const reportResponse = await fetch(`${base}/api/reports/${encodeURIComponent(reportId)}`);
  if (!reportResponse.ok) throw new Error(`report HTTP ${reportResponse.status}`);
  const { report } = await reportResponse.json();
  const evidence = report.evidence || {};
  const checks = [];

  checks.push({ name: 'report is real model', ok: report.isDemo === false, value: report.isDemo });
  checks.push({ name: 'timeline has windows', ok: (report.timeline || []).length > 0, value: (report.timeline || []).length });
  const modalityIds = (report.modalities || []).map((item) => item.id);
  const expectedModalities = report.file.kind === 'video'
    ? ['video', 'audio', 'temporal', 'metadata']
    : ['audio', 'temporal', 'metadata'];
  checks.push({
    name: 'four-dimensional modalities',
    ok: expectedModalities.every((item) => modalityIds.includes(item)),
    value: modalityIds,
  });
  checks.push({
    name: 'technical metadata',
    ok: Boolean(report.technical && report.technical.formatName),
    value: report.technical ? report.technical.formatName : null,
  });

  if (report.file.kind === 'audio') {
    const image = evidence.spectrogram && evidence.spectrogram.image;
    checks.push({ name: 'audio spectrum image', ok: Boolean(image), value: image || null });
    if (image) {
      const response = await fetch(base + image);
      checks.push({ name: 'spectrum HTTP 200', ok: response.ok, value: response.status });
      const type = response.headers.get('content-type') || '';
      await response.arrayBuffer();
      checks.push({ name: 'spectrum is image', ok: type.startsWith('image/'), value: type });
    }
  } else {
    const frames = evidence.frames || [];
    checks.push({ name: 'video has keyframes', ok: frames.length > 0, value: frames.length });
    for (const frame of frames) {
      const response = await fetch(base + frame.image);
      await response.arrayBuffer();
      checks.push({ name: `frame ${frame.image} HTTP 200`, ok: response.ok, value: response.status });
    }
    const audioImage = evidence.spectrogram && evidence.spectrogram.image;
    checks.push({ name: 'video audio spectrum image', ok: Boolean(audioImage), value: audioImage || null });
    if (audioImage) {
      const response = await fetch(base + audioImage);
      const type = response.headers.get('content-type') || '';
      await response.arrayBuffer();
      checks.push({ name: 'video audio spectrum HTTP 200', ok: response.ok, value: response.status });
      checks.push({ name: 'video audio spectrum is image', ok: type.startsWith('image/'), value: type });
    }
  }

  const failed = checks.filter((item) => !item.ok);
  console.log(JSON.stringify({ reportId, kind: report.file.kind, verdict: report.verdict, checks, ok: failed.length === 0 }, null, 2));
  process.exit(failed.length === 0 ? 0 : 1);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
