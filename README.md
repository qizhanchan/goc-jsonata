# goc-jsonata

[jsonata-js](https://github.com/jsonata-js/jsonata) 的 [goc](https://github.com/qizhanchan/goc) 实现。

[JSONata](https://jsonata.org/) 是一种查询和转换 JSON 数据的语言。[goc](https://github.com/qizhanchan/goc) 是一种 Go 风格语法、没有垃圾回收的系统编程语言。本仓库包含：

- 一个可以嵌入 goc 程序的库；
- 命令行工具 `jsonata`；
- HTTP 规则服务 `jsonatad`：上传规则，带版本保存在磁盘上，通过接口求值。

特点：

- **兼容**：通过 jsonata-js 2.3.3（提交 [`8be5a9b`](https://github.com/jsonata-js/jsonata/tree/8be5a9b)）的全部官方用例，共 2,030 条。有意的差异见 [`docs/compatibility.md`](docs/compatibility.md)。
- **数字不丢精度**：`9007199254740993` 进出都是原值，JavaScript 会变成 `9007199254740992`。
- **快**：在仓库自带的测试数据上，吞吐约为 jsonata-js 的 10 倍，见 [`docs/performance.md`](docs/performance.md)。规则编译一次，可以由多个线程同时使用。
- **有界**：时间、内存、递归深度和正则步数都有上限，失控的规则会报错，不会拖垮进程。
- **扩展函数**：内置 `$moment`、`$unescapeHtml`，以及可选的十进制精确求和。

## 构建

需要 [goc](https://github.com/qizhanchan/goc) 0.1.0 以上。在 macOS 15 以上、Apple 芯片的机器上用 [Homebrew](https://brew.sh/) 安装：

```sh
brew install qizhanchan/tap/goc
```

也可以用 goc 的 [`dev` 分支](https://github.com/qizhanchan/goc/tree/dev)自己构建。`main` 分支暂时不行：`jsonatad` 用到的 `net/http` 接口，以及下面性能数字依赖的编译器优化，目前只在 `dev` 和 0.1.0 里。

然后编译本项目：

```sh
git clone https://github.com/qizhanchan/goc-jsonata
cd goc-jsonata
mkdir -p bin
goc build -O 2 -o bin/jsonata ./cmd/jsonata
goc build -O 2 -o bin/jsonatad ./cmd/jsonatad
```

目前在 macOS（Apple 芯片）上开发和测试。

## 命令行

```text
$ echo '{"a":42}' | bin/jsonata eval 'a + 1'
43
$ echo '{"items":[{"price":2,"n":3},{"price":5,"n":1}]}' | bin/jsonata eval '$sum(items.(price * n))'
11
$ echo '{"id":9007199254740993}' | bin/jsonata eval '{"id": id, "next": id + 1}'
{"id":9007199254740993,"next":9007199254740994}
```

- `jsonata eval EXPR`：从标准输入读一个 JSON，输出结果。
- `jsonata batch`：每行一个请求 `{"id", "expr", "data", "bindings", "depth", "timelimit", "now"}`，每行一个结果，`id` 原样返回。
- `jsonata ast`：每行一个 `{"id", "expr"}`，输出语法树或语法错误。

`eval` 和 `batch` 支持 `--profile standard|decimal` 和 `--bindings DIR`，含义见[扩展](docs/compatibility.md#扩展)。

## 在 goc 程序里使用

goc 目前不会自动下载依赖：先把本仓库克隆到你的程序旁边，再在你的 `goc.mod` 里指向它。

```text
module example.com/app

require github.com/qizhanchan/goc-jsonata v0.1.0

replace github.com/qizhanchan/goc-jsonata => ../goc-jsonata
```

然后写 `main.goc`，用 `goc run .` 运行：

```goc
package main

import (
	"fmt"

	jsonata "github.com/qizhanchan/goc-jsonata"
)

func main() {
	expr, err := jsonata.Compile([]const byte("a + 1"))
	if err != nil {
		fmt.Println(err)
		return
	}
	var s jsonata.Session
	out, defined, err := s.EvaluateJSON(&expr, []const byte(`{"a":1}`), []const jsonata.Binding{},
		jsonata.Options{TimeLimitMs: 1000, MemoryLimit: 64 << 20})
	if err != nil {
		fmt.Println(jsonata.ErrorCode(err), err)
		return
	}
	fmt.Println(defined, string(out)) // true 2
}
```

- `Expr` 编译后只读，可以由多个线程共享。
- `Session` 是一个线程的求值内存，可以反复使用；`EvaluateJSON` 返回的字节在下一次调用前有效。只求值一次时可以直接用 `expr.EvaluateJSON`。
- `defined` 为 `false` 表示结果是 JSONata 的 undefined。
- `Options` 的零值都取默认值：`MaxDepth`、`TimeLimitMs`、`MemoryLimit`、`NowMillis`（配合 `NowSet`）、`Profile`、`Globals`。

## HTTP 服务

```text
$ bin/jsonatad --addr 127.0.0.1:8090 --data-dir ./data &
$ curl -X PUT http://127.0.0.1:8090/v1/rules/demo -d '{"expression":"a + b"}'
{"version":1}
$ curl -X POST http://127.0.0.1:8090/v1/rules/demo/evaluate -d '{"a":1,"b":2}'
{"result":3}
```

全部参数、接口和行为见 [`docs/server.md`](docs/server.md)。

## 目录

| 目录 | 作用 |
|---|---|
| `jsonata.goc`、`globals.goc` | 公共 API |
| `value/` | 值、JSON 编解码、精确数字 |
| `parser/` | 词法、语法、语法树处理 |
| `eval/` | 求值器和内置函数 |
| `format/` | 日期和数字的格式化与解析 |
| `regex/` | JavaScript 语义的正则，带步数预算 |
| `moment/`、`htmlentity/` | 扩展函数 |
| `server/` | HTTP 服务 |
| `cmd/` | `jsonata` 和 `jsonatad` |
| `testdata/` | 官方用例和用参考实现生成的标准答案 |
| `tools/` | 检查、随机对比和性能测量 |

内部设计见 [`docs/design.md`](docs/design.md)。

## 测试

```sh
tools/accept.sh all              # 格式、vet、单元测试、官方用例、数字精度
node tools/e2e.mjs bin/jsonatad  # HTTP 服务端到端
```

需要 Node.js 22，不用 `npm install`。`tools/accept.sh all` 约 3 分钟，服务端测试的日志较多，结果看最后一行。`tools/accept.sh` 依次找 `$GOC`、`PATH` 里的 `goc` 和 `../goc/bin/goc`。
`tools/fuzz` 的随机对比和 `tools/bench` 的性能对比还需要参考实现，它们不随仓库分发：

```sh
git clone https://github.com/jsonata-js/jsonata third_party/jsonata-js
git -C third_party/jsonata-js checkout 8be5a9b
mkdir -p third_party/npm && cd third_party/npm
for p in moment@2.29.4 he@1.2.0 decimal.js@10.4.3; do
  npm pack "$p" && mkdir -p "${p%@*}" && tar xzf "${p%@*}-${p#*@}.tgz" --strip-components 1 -C "${p%@*}"
done
```

## 许可证

[MIT](LICENSE)。参考或移植的第三方项目及其许可证见 [`NOTICE`](NOTICE)。
