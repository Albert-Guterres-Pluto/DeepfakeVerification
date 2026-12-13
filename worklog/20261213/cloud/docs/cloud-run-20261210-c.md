# verispect-c 云上验收记录

日期：2026-12-10  
应用源码：`demo1`（含 C 前端 `public/`）  
部署 Skill：`stack-deploy`  
应用名：`verispect-c`

## 资源

| 资源 | 值 |
|---|---|
| ECS 公网 | `http://120.46.81.229:8080/` |
| ECS 私网 | `10.254.1.143` |
| RDS 私网 | `10.254.1.147:3306` |
| Redis 私网 | `10.254.1.19:6379` |
| OBS | `verispect-evidence-923041`（私有桶，cn-north-4） |
| Redis 白名单 | `10.254.1.143/32` |
| 服务 | `verispect-c.service` |
| 模型入口 | `https://felt-invitation-eau-would.trycloudflare.com` |

## health

```json
{
  "api": "ok",
  "rds": "ok",
  "redis": "ok",
  "inference": "remote"
}
```

存储：

```text
RDS for MySQL
reports = 1
```

## 真实模型分析

```text
report  = JW-20261210-47F1
file    = zh_female_hello.wav
isDemo  = false
verdict = forged
rawScore = 0.9999855756759644
modelId = nii-yamagishilab/wav2vec-small-anti-deepfake
```

## OBS 上传验证

```text
upload  = up_9abccddc15aad9ba
storage = obs
object  = obs://verispect-evidence-923041/evidence/up_9abccddc15aad9ba.wav
report  = JW-20261210-0AAC
chain   = obs://verispect-evidence-923041/evidence/up_9abccddc15aad9ba.wav
health  = obs: ok（177 ms）
```

`stack-deploy` 已加入 OBS 步骤：一次运行会创建 ECS、RDS、Redis、私有 OBS 桶，并把四组 env 合并后重启服务。  
云日志 LTS / WAF 网关不实现，已从服务清单和 health 中删除。

## C 前端：

- 云上架构页：RDS/Redis/模型均显示“正常”
- 检测记录页：1 条，来自 RDS
- 报告页：真实模型标识、D3/证据链、RDS/Redis 信息正常
- 无浏览器控制台错误

## 本次踩坑

1. 当前公网 IP 从 `59.64.129.192` 变成 `59.64.129.254`，第一次 preflight 失败；用新 IP 重跑。
2. 新 ECS 复用了同一公网 IP，SSH known_hosts 仍是旧主机指纹；清理 `120.46.81.229` 旧记录。
3. Windows 写 env 默认 CRLF，远程 `source` 后 `APP_DIR` 带 `\r`，mysql2 路径错误；已修 `stack-deploy` 为 LF，并在远程 source 前清 CR。

## 清理

```powershell
python .codeartsdoer\skills\stack-deploy\scripts\destroy_stack.py `
  --stack-workdir ..\demo1\.auto-deploy-stack --auto-approve
```

默认销毁 ECS/RDS/Redis/OBS；保留 VPC、子网、安全组。  
OBS 会先清空所有对象版本和 delete marker，再删桶。若要保留证据，加 `--keep-obs`。
