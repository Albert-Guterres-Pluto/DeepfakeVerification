'use strict';

const net = require('node:net');

const RDS_KEYS = ['RDS_HOST', 'RDS_USER', 'RDS_PASSWORD', 'RDS_DATABASE'];
const REDIS_KEYS = ['REDIS_HOST', 'REDIS_PASSWORD'];
const OBS_KEYS = ['OBS_BUCKET', 'OBS_ACCESS_KEY', 'OBS_SECRET_KEY'];

function hasEnv(keys) {
  return keys.every((key) => Boolean(String(process.env[key] || '').trim()));
}

function nowMs() {
  return Date.now();
}

function safeError(error) {
  const code = error && error.code ? `${error.code}: ` : '';
  const message = error && error.message ? error.message : String(error || 'unknown error');
  return `${code}${message}`
    .replace(/password\s*=\s*[^&\s]+/gi, 'password=***')
    .replace(/identified by\s+'[^']*'/gi, "identified by '***'")
    .slice(0, 300);
}

function notConfigured(keys) {
  return {
    status: 'not_configured',
    configured: false,
    required: keys,
    latencyMs: null,
  };
}

function tcpCheck(host, port, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const started = nowMs();
    const socket = net.createConnection({ host, port });
    let settled = false;

    const finish = (ok, error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        ok,
        latencyMs: nowMs() - started,
        error: ok ? null : safeError(error || new Error('tcp timeout')),
      });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false, new Error('tcp timeout')));
    socket.once('error', (error) => finish(false, error));
  });
}

/**
 * RDS 探活：创建一次性连接池，执行 SELECT 1。
 * mysql2 未安装时返回 unavailable，而不是让进程崩溃。
 */
async function checkRds() {
  if (!hasEnv(RDS_KEYS)) return notConfigured(RDS_KEYS);

  const host = process.env.RDS_HOST;
  const port = Number(process.env.RDS_PORT || 3306);
  const tcp = await tcpCheck(host, port);
  if (!tcp.ok) {
    return {
      status: 'error',
      configured: true,
      host,
      port,
      latencyMs: tcp.latencyMs,
      error: tcp.error,
      stage: 'tcp',
    };
  }

  let pool;
  const started = nowMs();
  try {
    const mysql = require('mysql2/promise');
    pool = mysql.createPool({
      host,
      port,
      user: process.env.RDS_USER,
      password: process.env.RDS_PASSWORD,
      database: process.env.RDS_DATABASE,
      connectionLimit: 1,
      connectTimeout: 3000,
      waitForConnections: true,
      enableKeepAlive: true,
    });

    const [rows] = await pool.query('SELECT 1 AS ok, VERSION() AS version');
    const row = Array.isArray(rows) && rows[0] ? rows[0] : {};
    return {
      status: row.ok === 1 ? 'ok' : 'error',
      configured: true,
      host,
      port,
      database: process.env.RDS_DATABASE,
      version: row.version || null,
      latencyMs: nowMs() - started,
    };
  } catch (error) {
    const missing = error && error.code === 'MODULE_NOT_FOUND';
    return {
      status: missing ? 'unavailable' : 'error',
      configured: true,
      host,
      port,
      latencyMs: nowMs() - started,
      error: missing ? 'mysql2 is not installed; run npm install' : safeError(error),
    };
  } finally {
    if (pool) {
      try {
        await pool.end();
      } catch {
        /* noop */
      }
    }
  }
}

/**
 * Redis 探活：建立一次性连接，发送 PING。
 * ioredis 未安装时返回 unavailable。
 */
async function checkRedis() {
  if (!hasEnv(REDIS_KEYS)) return notConfigured(REDIS_KEYS);

  const host = process.env.REDIS_HOST;
  const port = Number(process.env.REDIS_PORT || 6379);
  const tcp = await tcpCheck(host, port);
  if (!tcp.ok) {
    return {
      status: 'error',
      configured: true,
      host,
      port,
      latencyMs: tcp.latencyMs,
      error: tcp.error,
      stage: 'tcp',
    };
  }

  let client;
  const started = nowMs();
  try {
    const Redis = require('ioredis');
    client = new Redis({
      host,
      port,
      password: process.env.REDIS_PASSWORD,
      connectTimeout: 3000,
      commandTimeout: 3000,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    client.on('error', () => {
      /* handled by connect()/ping() */
    });

    await client.connect();
    const pong = await client.ping();
    return {
      status: pong === 'PONG' ? 'ok' : 'error',
      configured: true,
      host,
      port,
      latencyMs: nowMs() - started,
      response: pong,
    };
  } catch (error) {
    const missing = error && error.code === 'MODULE_NOT_FOUND';
    return {
      status: missing ? 'unavailable' : 'error',
      configured: true,
      host,
      port,
      latencyMs: nowMs() - started,
      error: missing ? 'ioredis is not installed; run npm install' : safeError(error),
    };
  } finally {
    if (client) {
      try {
        client.disconnect();
      } catch {
        /* noop */
      }
    }
  }
}

/**
 * OBS 探活：HEAD bucket。未配置时跳过，不影响本地 JSON/mock。
 */
async function checkObs() {
  if (!hasEnv(OBS_KEYS)) return notConfigured(OBS_KEYS);
  const started = nowMs();
  try {
    const obs = require('./obs');
    const result = await obs.headBucket();
    return {
      status: 'ok',
      configured: true,
      bucket: result.bucket,
      endpoint: result.endpoint,
      latencyMs: nowMs() - started,
    };
  } catch (error) {
    return {
      status: 'error',
      configured: true,
      bucket: process.env.OBS_BUCKET,
      latencyMs: nowMs() - started,
      error: safeError(error),
    };
  }
}

function overallStatus(rds, redis, obs) {
  if (obs && (obs.status === 'error' || obs.status === 'unavailable')) return 'degraded';
  if (rds.status === 'ok' && redis.status === 'ok') return 'ok';
  if (rds.status === 'not_configured' && redis.status === 'not_configured') return 'demo';
  return 'degraded';
}

async function checkCloudHealth() {
  const [rds, redis, obs] = await Promise.all([checkRds(), checkRedis(), checkObs()]);
  return {
    overall: overallStatus(rds, redis, obs),
    checkedAt: new Date().toISOString(),
    rds,
    redis,
    obs,
  };
}

module.exports = {
  checkCloudHealth,
  checkRds,
  checkRedis,
  checkObs,
  __test: { hasEnv, safeError, overallStatus, tcpCheck },
};
