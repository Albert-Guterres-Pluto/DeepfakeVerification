'use strict';

let ObsClient = null;
let client = null;

function configured() {
  return Boolean(
    process.env.OBS_BUCKET &&
      process.env.OBS_ACCESS_KEY &&
      process.env.OBS_SECRET_KEY,
  );
}

function endpoint() {
  return process.env.OBS_ENDPOINT || 'obs.cn-north-4.myhuaweicloud.com';
}

function getClient() {
  if (!configured()) return null;
  if (client) return client;
  if (!ObsClient) {
    // Lazy require keeps local JSON/mock mode usable without the SDK installed.
    ObsClient = require('esdk-obs-nodejs');
  }
  client = new ObsClient({
    access_key_id: process.env.OBS_ACCESS_KEY,
    secret_access_key: process.env.OBS_SECRET_KEY,
    server: endpoint(),
    is_secure: true,
    max_retry_count: 3,
  });
  return client;
}

function invoke(method, params) {
  const obs = getClient();
  if (!obs) return Promise.reject(new Error('OBS 未配置'));
  return new Promise((resolve, reject) => {
    obs[method](params, (error, result) => {
      if (error) {
        const wrapped = new Error(`OBS ${method} 失败: ${error.code || error.status_code || ''} ${error.message || ''}`.trim());
        wrapped.statusCode = 502;
        wrapped.code = 'OBS_UPLOAD_FAILED';
        reject(wrapped);
        return;
      }
      const httpStatus = Number(result && result.CommonMsg && result.CommonMsg.Status);
      if (Number.isFinite(httpStatus) && httpStatus >= 400) {
        const wrapped = new Error(`OBS ${method} 失败: HTTP ${httpStatus}`);
        wrapped.statusCode = 502;
        wrapped.code = 'OBS_UPLOAD_FAILED';
        reject(wrapped);
        return;
      }
      resolve(result);
    });
  });
}

function keyFor(uploadId, ext) {
  return `evidence/${uploadId}${ext || ''}`;
}

function objectUrl(key) {
  return `obs://${process.env.OBS_BUCKET}/${key}`;
}

async function putEvidence({ localPath, uploadId, ext, contentType }) {
  const key = keyFor(uploadId, ext);
  await invoke('putObject', {
    Bucket: process.env.OBS_BUCKET,
    Key: key,
    SourceFile: localPath,
    ContentType: contentType || 'application/octet-stream',
  });
  return {
    bucket: process.env.OBS_BUCKET,
    key,
    url: objectUrl(key),
    endpoint: endpoint(),
  };
}

async function headBucket() {
  const started = Date.now();
  await invoke('headBucket', { Bucket: process.env.OBS_BUCKET });
  return {
    status: 'ok',
    configured: true,
    bucket: process.env.OBS_BUCKET,
    endpoint: endpoint(),
    latencyMs: Date.now() - started,
  };
}

async function headObject(key) {
  return invoke('getObjectMetadata', { Bucket: process.env.OBS_BUCKET, Key: key });
}

module.exports = {
  configured,
  endpoint,
  keyFor,
  objectUrl,
  putEvidence,
  headBucket,
  headObject,
  __test: { keyFor, objectUrl },
};
