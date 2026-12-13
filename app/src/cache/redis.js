'use strict';

const Redis = require('ioredis');

let client = null;

function configured() {
  return Boolean(process.env.REDIS_HOST && process.env.REDIS_PASSWORD);
}

function getRedis() {
  if (!configured()) {
    throw new Error('Redis is not configured (REDIS_HOST / REDIS_PASSWORD)');
  }
  if (!client) {
    client = new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD,
      connectTimeout: 3000,
      commandTimeout: 3000,
      maxRetriesPerRequest: 2,
      enableOfflineQueue: true,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
    client.on('error', () => {
      /* 由调用方处理命令错误；避免 unhandled error */
    });
  }
  return client;
}

async function ping() {
  return getRedis().ping();
}

async function close() {
  if (client) {
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
    client = null;
  }
}

module.exports = { configured, getRedis, ping, close };
