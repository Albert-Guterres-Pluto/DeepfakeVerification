'use strict';

const TTL_SECONDS = 3600;
const memory = new Map();

function redisModule() {
  if (!process.env.REDIS_HOST || !process.env.REDIS_PASSWORD) return null;
  try {
    return require('./redis');
  } catch {
    return null;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function isExpired(item) {
  return item && item.expiresAt && item.expiresAt <= Date.now();
}

function setMemory(id, data) {
  memory.set(id, { ...data, expiresAt: Date.now() + TTL_SECONDS * 1000 });
}

function getMemory(id) {
  const item = memory.get(id);
  if (!item) return null;
  if (isExpired(item)) {
    memory.delete(id);
    return null;
  }
  const { expiresAt, ...data } = item;
  void expiresAt;
  return data;
}

async function write(id, data) {
  const redis = redisModule();
  let driver = 'memory';
  if (redis && redis.configured()) {
    try {
      await redis.getRedis().set(
        `task:${id}:progress`,
        JSON.stringify({ ...data, driver: 'redis' }),
        'EX',
        TTL_SECONDS,
      );
      driver = 'redis';
    } catch {
      driver = 'memory';
    }
  }
  setMemory(id, { ...data, driver });
  return { driver };
}

async function read(id) {
  const redis = redisModule();
  if (redis && redis.configured()) {
    try {
      const raw = await redis.getRedis().get(`task:${id}:progress`);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to memory */
    }
  }
  return getMemory(id);
}

async function create({ id, fileName, kind }) {
  const data = {
    id,
    status: 'processing',
    stage: 'queued',
    stageLabel: '等待开始',
    percent: 0,
    fileName: fileName || '未命名检材',
    kind: kind || 'video',
    reportId: null,
    error: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  const result = await write(id, data);
  return { ...data, driver: result.driver };
}

async function update(id, patch) {
  const current = (await read(id)) || { id, createdAt: nowIso() };
  const next = {
    ...current,
    ...patch,
    id,
    updatedAt: nowIso(),
  };
  const result = await write(id, next);
  return { ...next, driver: result.driver };
}

async function complete(id, reportId) {
  return update(id, {
    status: 'succeeded',
    stage: 'done',
    stageLabel: '报告已签发',
    percent: 100,
    reportId,
    error: null,
  });
}

async function fail(id, error) {
  return update(id, {
    status: 'failed',
    stage: 'failed',
    stageLabel: '分析失败',
    error: String(error && error.message ? error.message : error).slice(0, 300),
  });
}

async function get(id) {
  return read(id);
}

module.exports = {
  create,
  update,
  complete,
  fail,
  get,
  TTL_SECONDS,
  __test: { memory },
};
