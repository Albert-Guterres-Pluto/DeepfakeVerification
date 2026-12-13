# 生产流程记录 · 2026-12-13

本目录按三个区域记录项目从第一版到当前可用版本的生产过程：

```text
cloud/     云端生产：ECS、RDS、Redis、OBS、部署、销毁、健康检查
model/     模型研发：选型、分窗、版本对比、远程推理与联调
frontend/  前端生产：第一版静态页 → BFF 联调 → 证据动态化
```

说明：

- 不记录个人姓名，只记录系统、决策和验证结果。
- 不包含 `.env`、Token、密码、AK/SK、原始音视频、模型权重。
- `model/` 记录模型研发与接入流程，具体评测数据见对应版本的验证记录。
- 报告 JSON 是验证样本，不含登录凭据。

## 三个区的入口

- [云端生产流程](cloud/README.md)
- [模型研发与接入流程](model/README.md)
- [前端创建流程](frontend/README.md)

## 线上验证环境

```text
前端 / BFF: http://119.3.224.237:8080/
health: api/rds/redis/obs=ok, inference=remote
```

资源地址只用于验证记录，不含登录凭据。
