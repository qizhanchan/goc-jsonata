# HTTP 规则服务 jsonatad

```sh
bin/jsonatad --addr 127.0.0.1:8090 --data-dir ./data
```

## 参数

大小可以写字节数或 `K`/`M`/`G`（1024 进位），时间可以写毫秒数、`500ms` 或 `5s`。

| 参数 | 默认 | 说明 |
|---|---|---|
| `--addr` | `127.0.0.1:8090` | 监听地址。监听非本机地址时必须设置 `JSONATAD_TOKEN`，否则拒绝启动 |
| `--data-dir` | `./data` | 规则目录 |
| `--profile` | `standard` | `standard` 或 `decimal`，见[扩展](compatibility.md#扩展) |
| `--bindings` | 无 | 全局表目录，启动时读取 `<name>.json` |
| `--workers` | CPU 核数 | 求值线程数 |
| `--queue` | `1024` | 排队的求值上限，满了返回 503 |
| `--eval-timeout` | `5s` | 单次求值的时间上限 |
| `--eval-memory` | `512M` | 单次求值的内存上限 |
| `--max-body` | `40M` | 请求体上限，超过返回 413 |
| `--max-expression` | `1M` | 表达式上限 |
| `--max-inflight` | `1G` | 同时接收的请求体总量上限，超过返回 503；不能小于 `--max-body` |
| `--read-timeout` | `60s` | 读请求体的超时；请求头最多 10 秒，空闲连接保留 620 秒 |
| `--write-timeout` | `60s` | 写响应的超时，不含求值时间 |
| `--keep-versions` | `20` | 每条规则保留的版本数 |
| `--version-cache` | `64` | 旧版本的编译缓存条数，0 关闭 |
| `--log-level` | `info` | `debug`、`info`、`warn`、`error` |

令牌只从环境变量 `JSONATAD_TOKEN` 读取。设置后，除 `/healthz` 外的请求都要带 `Authorization: Bearer <令牌>`。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| `PUT` | `/v1/rules/{name}` | 上传规则，请求体 `{"expression": "..."}`，返回版本号 |
| `GET` | `/v1/rules` | 列出规则 |
| `GET` | `/v1/rules/{name}` | 取规则，`?version=` 取旧版本 |
| `DELETE` | `/v1/rules/{name}` | 删除规则 |
| `POST` | `/v1/rules/{name}/evaluate` | 求值，请求体就是输入 JSON，`?version=` 可选 |
| `POST` | `/v1/evaluate` | 调试用，不保存：`{"expression", "input", "bindings"}` |
| `GET` | `/healthz` | 健康检查 |
| `GET` | `/metrics` | Prometheus 指标 |

规则名是 1 到 128 个字母、数字、`.`、`_`、`-`，不能是 `.` 或 `..`。

```text
$ curl -X PUT http://127.0.0.1:8090/v1/rules/demo -d '{"expression":"a + b"}'
{"version":1}
$ curl -X PUT http://127.0.0.1:8090/v1/rules/demo -d '{"expression":"a + b + 1"}'
{"version":2}
$ curl -X POST http://127.0.0.1:8090/v1/rules/demo/evaluate -d '{"a":1,"b":2}'
{"result":4}
$ curl -X POST 'http://127.0.0.1:8090/v1/rules/demo/evaluate?version=1' -d '{"a":1,"b":2}'
{"result":3}
$ curl -X POST http://127.0.0.1:8090/v1/evaluate -d '{"expression":"a + $c","input":{"a":1},"bindings":{"c":3}}'
{"result":4}
$ curl -X PUT http://127.0.0.1:8090/v1/rules/demo -d '{"expression":"1 +"}'
{"error":{"code":"S0207","message":"Unexpected end of expression","position":3,"token":"(end)"}}
$ curl -X DELETE http://127.0.0.1:8090/v1/rules/demo
{"deleted":true}
```

求值成功返回 `{"result": ...}`，结果是 undefined 时返回 `{}`。失败返回 `{"error": {"code", "message", "position", "token"}}`：

| 状态码 | 情况 |
|---|---|
| 400 | 请求不是合法 JSON，或规则编译失败（不影响已有规则） |
| 401 | 缺少令牌或令牌不对 |
| 404、405 | 没有这条规则或这个版本；方法不对 |
| 413 | 请求体过大 |
| 422 | 求值错误，`code` 是 JSONata 错误码 |
| 503 | 排队已满或接收总量超限，带 `Retry-After` |

## 行为

- **版本**：从 1 递增。内容与最新版本相同时返回已有版本号。删除后重建，版本号不会重复使用。
- **落盘**：每个版本一个文件，先写临时文件并同步到磁盘，再改名。启动时跳过损坏的文件并记日志。
- **内存**：只有每条规则的最新版本常驻内存，旧版本用到时再编译。
- **隔离**：编译和求值都在固定的工作线程上执行，慢规则不影响健康检查和其它连接。客户端断开后，还在排队的求值会被取消。
- **先检查再接收**：令牌、路径、大小和总量都在读取请求体之前检查。
- **日志**：标准错误输出，每行一个 JSON，只记规则名、状态、耗时和错误码，不记令牌、输入和表达式。
- **退出**：收到 SIGTERM 或 SIGINT 后停止接收新连接，最多等 10 秒处理完在途请求。
- **崩溃**：goc 的 panic 会直接结束进程，生产环境请配进程管理器自动重启。规则已经落盘，不会丢。
