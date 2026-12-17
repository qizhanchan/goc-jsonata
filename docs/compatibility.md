# 与 jsonata-js 的差异

行为以 [jsonata-js](https://github.com/jsonata-js/jsonata) 2.3.3（提交 `8be5a9b`）为准，官方用例 2,030 条全部通过。下面是有意的不同。

## 数字

jsonata-js 把所有数字当成 IEEE-754 double，超过 2^53 的整数会变。这里：

- int64 范围内的整数精确保存和运算；溢出时改用 double。
- int64 和 double 都装不下的数字（更大的整数、位数更多的小数、`1e400`）原样保留，输出时照写，比较时按十进制数值精确比较；参与算术时转成 double。
- 除不尽的除法、小数运算和 JavaScript 一样按 double 算：`0.1 + 0.2` 仍是 `0.30000000000000004`。
- 整数格式化、取整、解析在超过 2^53 时保持精确。

## 其它

- **对象键顺序**：保持插入顺序。JavaScript 会把形如整数的键提到前面。
- **正则**：不带 `u` 标志时，emoji 这类字符按一个字符算，JavaScript 按两个 UTF-16 单元算。
- **日期**：没写时区的日期时间按 UTC 读，jsonata-js 2.3.3 按本机时区读。写坏的 ISO 日期（如 `1997-01:28`）报 `D3110`，V8 会猜一个时间。
- **缺少参数**：少数会让 jsonata-js 抛出 JavaScript 内部错误的调用（如格式为 undefined 的 `$formatNumber`）返回带错误码的错误。

## 自有的错误码

| 错误码 | 含义 |
|---|---|
| `U1002` | 超过内存上限 |
| `U1003` | 值或表达式嵌套过深（1000 层） |
| `U1004` | 正则执行步数过多 |
| `S0300` | 正则语法错误 |

一个数展开后超过 200 万字符时报 `D1001`。超时是 `D1012`，递归过深是 `D1011`，与 jsonata-js 相同。

## 扩展

标准 JSONata 没有，这里内置：

- **`$moment(x?, format?)`**：参照 moment 2.29.4。方法有 `format`、`utc`、`utcOffset`、`isValid`、`local`、`clone`、`unix`、`valueOf`、`toISOString`。
  - `utc()`、`utcOffset(x)` 返回新对象，不改原来的；moment 会改对象本身。
  - 没写时区按 UTC。写进 JSON 时是 `toISOString()` 的结果，无效日期是 `null`。
- **`$unescapeHtml(s)`**：参照 he 1.2.0 的 `he.decode`。
- **`decimal` 配置**：`--profile decimal` 或 `Options.Profile = ProfileDecimal`。`$sum` 改成十进制精确求和：元素可以是数字或数字字符串，undefined 得 0，参数不是数组时原样返回。默认的 `standard` 配置与 jsonata-js 一致。
- **全局表**：`--bindings DIR` 或 `LoadGlobals(dir)` 在启动时读取目录里的 `<name>.json`，规则里写 `$name` 使用。所有求值共享同一份解析结果。文件名必须是合法的变量名，内容必须是合法 JSON，否则拒绝启动。
