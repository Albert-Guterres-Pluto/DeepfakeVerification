'use strict';

const MODELS = require('./engine').MODELS;

const REGION_LABELS = {
  'cn-north-4': '华北-北京四',
  'cn-north-1': '华北-北京一',
  'cn-east-3': '华东-上海一',
  'cn-east-2': '华东-上海二',
  'cn-south-1': '华南-广州',
  'cn-southwest-2': '西南-贵阳一',
};

function configured(...keys) {
  return keys.every((key) => Boolean(process.env[key]));
}

function service(id, name, en, role, ready, detail, envKeys = []) {
  return {
    id,
    name,
    en,
    role,
    status: ready ? 'ready' : 'demo',
    label: ready ? '已配置' : '演示适配',
    detail,
    envKeys,
  };
}

/**
 * 返回华为云资源接入状态。演示环境不伪装成真实连通：
 * 未配置环境变量时统一显示“演示适配”，配置后才显示“已配置”。
 * 生产环境可在此扩展 OBS SDK、RDS/Redis 探活调用。
 */
function getCloudStatus() {
  const region = process.env.HUAWEI_REGION || 'cn-east-3';
  const mode = process.env.HUAWEI_CLOUD_MODE || 'demo';
  const obsReady = configured('OBS_BUCKET', 'OBS_ACCESS_KEY', 'OBS_SECRET_KEY');
  const rdsReady = configured('RDS_HOST', 'RDS_USER', 'RDS_PASSWORD', 'RDS_DATABASE');
  const redisReady = configured('REDIS_HOST', 'REDIS_PASSWORD');
  const modelReady = configured('MODELARTS_ENDPOINT', 'MODELARTS_TOKEN');

  return {
    mode,
    region,
    regionLabel: REGION_LABELS[region] || region,
    updatedAt: new Date().toISOString(),
    services: [
      service(
        'obs',
        '对象存储 OBS',
        'Object Storage Service',
        '检材原始文件与证据帧直传、生命周期清理',
        obsReady,
        obsReady ? `Bucket: ${process.env.OBS_BUCKET}` : '浏览器 → 本地演示存储；配置后切换为 OBS 分片直传',
        ['OBS_BUCKET', 'OBS_ACCESS_KEY', 'OBS_SECRET_KEY'],
      ),
      service(
        'rds',
        '云数据库 RDS for MySQL',
        'Relational Database',
        '鉴别记录、案件元数据、报告索引持久化',
        rdsReady,
        rdsReady ? `Host: ${process.env.RDS_HOST}` : '当前使用 data/reports.json；配置后写入 RDS',
        ['RDS_HOST', 'RDS_USER', 'RDS_PASSWORD', 'RDS_DATABASE'],
      ),
      service(
        'redis',
        '分布式缓存 Redis',
        'Cache for Redis',
        '文件指纹去重、热点报告缓存、限流计数',
        redisReady,
        redisReady ? `Host: ${process.env.REDIS_HOST}` : '当前使用进程内缓存；配置后启用 Redis',
        ['REDIS_HOST', 'REDIS_PASSWORD'],
      ),
      service(
        'modelarts',
        'AI 开发平台 ModelArts',
        'ModelArts',
        '视觉 / 音频 / 融合模型在线推理',
        modelReady,
        modelReady ? '在线服务已配置' : '当前使用本地演示推理器；配置后切换在线服务',
        ['MODELARTS_ENDPOINT', 'MODELARTS_TOKEN'],
      ),
      service(
        'ecs',
        '弹性云服务器 ECS',
        'Elastic Cloud Server',
        '承载 Node.js Web 服务与报告渲染',
        true,
        'Docker 单容器部署 · 2 vCPU / 4 GB 起',
        [],
      ),
    ],
    models: MODELS,
    health: {
      api: 'ok',
      storage: 'json-fallback',
      inference: modelReady ? 'modelarts' : 'demo-engine',
    },
  };
}

module.exports = { getCloudStatus };
