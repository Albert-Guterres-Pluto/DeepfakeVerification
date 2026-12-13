# 云端生产流程

## 目标

让前端、BFF、数据库、缓存、对象存储和远程模型形成一条可验证的链路：

```text
C 前端
→ ECS + Node BFF
→ RDS / Redis / OBS
→ 远程模型
```

## 生产时间线

### 1. 网络基线

- 复用 VPC `auto-deploy-vpc-demo`，`10.254.0.0/16`
- 子网 `auto-deploy-subnet-demo`，`10.254.1.0/24`
- 安全组按 SSH / 应用 / RDS / Redis 拆分

### 2. ECS + BFF

- Ubuntu 22.04
- Node.js 18+
- `systemd` 服务运行 `server.js`
- 对公网开放 8080，SSH 仅当前公网 IP
- BFF 托管 C 静态前端并暴露 `/api/*`

### 3. RDS

- RDS for MySQL 8.0
- 库 `verispect`
- 应用账号 `verispect_app`
- 导入 `db/schema.sql`
- 通过 SSH + mysql2 执行 GRANT（RDS 权限 API 有 `RDS.0005` 问题）

### 4. Redis

- DCS Redis 5.0 单机
- 任务进度 `task:{id}:progress`
- DCS Provider 不允许 security_group_id 与 whitelist 同时配置，使用白名单
- 白名单只放 ECS 私网

### 5. OBS

- 私有桶，开启版本控制
- 上传原始检材到 `evidence/<uploadId>.<ext>`
- 报告 `chain.object` 写 `obs://...`
- 删除桶前必须清空所有对象版本和 delete marker

### 6. 远程模型

- BFF 通过 Cloudflare Tunnel 调 `/v1/infer/audio` 和 `/v1/infer/video`
- 模型地址/Token 只放 ECS env，不进前端
- 模型侧服务不在本仓库；本仓库保留 `model/` 记录

### 7. 前端

- C 前端放进 `public/`
- 同源 `/api/*`
- 上传、报告、历史、证据链、云上架构全部接 BFF

### 8. 健康检查

`GET /api/health`：

```text
api
rds
redis
obs
inference
```

云上架构页每 5 秒刷新。

### 9. 部署与销毁

- `stack-deploy.py`：ECS + RDS + Redis + OBS + env + schema + verify
- `destroy_stack.py`：RDS + Redis + ECS + OBS +（可选）SG
- 默认保留 VPC/子网/安全组；OBS 可 `--keep-obs`
- `destroy_obs.py`：先清版本，再删桶

## 踩坑记录

1. Windows env 写成 CRLF，远程 source 后路径带 `\r`；改为 LF。
2. 应用名变化但 auto-deploy 复用旧 SSH key，GRANT 找不到 key；优先使用 `resource-info.ssh_key_path`。
3. 公网 IP 变化导致 preflight 失败；使用当前 IP。
4. 新 ECS 复用旧公网 IP，known_hosts 旧指纹需要清理。
5. OBS `headBucket` 404 不抛 error，必须检查 `CommonMsg.Status`。
6. 报告 ID 只有 2 字节随机数，测试时出现重复；改为 3 字节。
7. VPC 删除被历史安全组阻塞；先清 SG，再删 VPC。

## 目录

```text
docs/         云上部署记录
screenshots/  云上架构、health、报告
code/         BFF、OBS、健康检查、stack-deploy、destroy 脚本
```

## 当前状态

```text
health = ok
rds = ok
redis = ok
obs = ok
inference = remote
```

不包含任何云端密码、Token 或 AK/SK。
