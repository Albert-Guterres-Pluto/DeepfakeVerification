# 生产流程记录 · 2026-12-13

本目录按三个区域记录项目从第一版到当前可用版本的生产过程：

```text
cloud/     云端生产：ECS、RDS、Redis、OBS、部署、销毁、健康检查
model/     模型接入：远程推理、阈值、证据、四维认证、待补空间
frontend/  前端生产：第一版静态页 → BFF 联调 → 证据动态化
```

说明：

- 不记录个人姓名，只记录系统、决策和验证结果。
- 不包含 `.env`、Token、密码、AK/SK、原始音视频、模型权重。
- `model/` 为模型侧留出空间；当前只记录接口、阈值实验和验证结果，不冒充完整模型仓库。
- 报告 JSON 是验证样本，不含登录凭据。

## 三个区的入口

- [云端生产流程](cloud/README.md)
- [模型接入与验证](model/README.md)
- [前端创建流程](frontend/README.md)

## 线上验证环境

```text
前端 / BFF: http://119.3.224.237:8080/
health: api/rds/redis/obs=ok, inference=remote
```

资源地址只用于验证记录，不含登录凭据。
