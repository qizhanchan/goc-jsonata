# 性能

与 [jsonata-js](https://github.com/jsonata-js/jsonata) 2.3.3（提交 `8be5a9b`）对比。两边都从输入的 JSON 字节开始计时，到输出的 JSON 字节为止；规则只编译一次，不计入时间。

## 吞吐

每秒求值次数，内存是进程的峰值：

| 并发 | jsonata-js | goc-jsonata | 倍数 |
|---|---|---|---|
| 1 | 2,601 次，127 MB | 25,444 次，5 MB | 9.8 |
| 4 | 7,250 次，505 MB | 77,936 次，6 MB | 10.8 |
| 8 | 9,339 次，1,041 MB | 109,623 次，9 MB | 11.7 |

goc-jsonata 是一个进程里的多个线程，共享编译好的规则。JavaScript 只有一个执行线程，所以 jsonata-js 用同样数量的 Node 进程，内存是各进程之和。

## 各条规则

单线程，每次求值的平均耗时：

| 规则 | jsonata-js | goc-jsonata | 内容 |
|---|---|---|---|
| `order` | 737 µs | 72 µs | 订单转换：嵌套对象、日期、正则、查表、求和 |
| `products` | 1,372 µs | 119 µs | 商品转换：高阶函数、排序、分组、合并 |
| `small` | 35 µs | 9 µs | 取三个字段并求和 |
| `small-with-table` | 24 µs | 8 µs | 取字段并查一张 250 行的表 |
| `tiny` | 17 µs | 7 µs | 只取一个字段 |

后三条规则的时间主要花在解析输入 JSON 上，所以差距小一些。

## HTTP 服务

`jsonatad`，客户端和服务在同一台机器上：

| 客户端 | 每秒请求 | p50 | p99 |
|---|---|---|---|
| 1 | 5,422 | 0.15 ms | 0.50 ms |
| 8 | 21,699 | 0.33 ms | 1.03 ms |
| 24 | 30,672 | 0.56 ms | 3.87 ms |

服务进程占用 16 MB 内存。客户端也占 CPU，所以这是下限。

## 测试条件

- Apple M5（4 个快核、6 个慢核），macOS 26.7，Node.js 22.23，goc 0.1.0，`-O 2`。
- 数据在 `tools/bench/data`，由 `gen-data.mjs` 随机生成：5 条规则，19 组规则与输入的组合，输入 1 到 27 KB。两边的输出完全相同。
- 测试机上有安全软件等后台程序。表里取几轮测量中最好的结果，每轮内两边交替运行；后台负载高时，多核的绝对值会低两到四成，倍数在 10 到 13 之间。
- 超过 4 个线程后会用到慢核，所以 8 个并发到不了 8 倍。

## 复现

先按 [README](../README.md#测试) 取得 jsonata-js，然后：

```sh
mkdir -p bin
(cd tools/bench && goc build -O 2 -o ../../bin/bench .)
goc build -O 2 -o bin/jsonatad ./cmd/jsonatad
python3 tools/bench/compare.py bin/bench third_party/jsonata-js/src/jsonata.js
python3 tools/bench/serve-bench.py bin/jsonatad tools/bench/data
```

`compare.py` 默认跑 5 轮，输出中位数，所以会比上面的表略低。
