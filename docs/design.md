# 设计

语义以 [jsonata-js](https://github.com/jsonata-js/jsonata) 的源码为准，有意的不同见 [`compatibility.md`](compatibility.md)。两个目标决定了大部分设计：

1. 规则编译一次，多个线程同时求值，互不等待；
2. 一次求值的全部内存一起释放，稳态下几乎不申请内存。

## 分层

```
cmd/jsonata   cmd/jsonatad ── server/
        └──────┬──────┘
         根包 jsonata
               │
             eval/ ── format/ regex/ moment/ htmlentity/
               │
            parser/
               │
             value/
```

## 值（`value/`）

值是可以随意复制的小枚举，内容放在 `Store` 里，用下标引用：

```goc
type Val enum {
	default Undef // JSONata 的 undefined，和 Null 不同
	Null
	Bool bool
	Int  int64   // 精确整数
	Num  float64 // 其它数
	Big  Str     // int64 和 double 都装不下的数，保留原文
	Str  Str     // Store.bytes 里的一段 UTF-8
	Arr  uint32  // Store.arrs 的下标
	Obj  uint32  // Store.objs 的下标
	Func uint32  // 由 eval 解释的函数
}
```

- 数组和对象的元素连续存放，建好后不再改。对象保持插入顺序，键多时带哈希下标。
- 每个数组、对象记录自己的嵌套深度，超过 1000 层报错，所以后面的递归都有界。
- 凡是绝对值不超过 2^53 的整数一定是 `Int`，比较和下标不用处理 `2.0`。
- `Store` 有字节上限，超过报 `U1002`。

字符串按字节存。参考实现里以 UTF-16 下标表示的位置（错误位置、`$match` 的 `index`）会换算，落单的代理项按 WTF-8 保存。

## 解析（`parser/`）

语法树也用下标，不用指针：`Program` 里是一个连续的节点数组。编译后只读，可以跨线程共享。变量名在编译时编号，求值时不比较字符串。错误码、位置和 token 与参考实现一致。

## 求值（`eval/`）

`Interp` 是一次求值的全部可变状态，直接在语法树上递归。

- **环境**：帧之间是父链，帧内绑定是池里的链表。
- **临时值**放在几个公用的栈上：记下长度，压入，用完截回。
- **尾调用**用跳板，不占栈；递归深度、线程栈和时间在每个节点检查。
- **回滚**：条件、过滤和回调的中间结果只用来判断真假时，用完就把 `Store` 截回原处，所以长循环不会一直占内存。
- **路径**：`$x.a.b` 中上一步只有一个非数组元素时，直接交给下一步，不包成序列。
- **排序**按参考实现的归并顺序比较。比较函数可能自相矛盾，这时结果取决于比较顺序。
- **`$eval`**：同一次求值里，重复的源文本只编译一次。

## 并发

规则编译和全局表加载完成后全部只读。求值时，线程只写自己的 `Session`：值、临时栈、正则草稿和输出缓冲都在里面，用完保留容量给下一次用，超过 2 MB 的缓冲会还给系统。

有一条规矩：**求值路径上不要按值复制带 `string` 的共享结构**。goc 的字符串带原子引用计数，复制会让所有线程写同一条缓存行。看每次求值的 CPU 周期数是否随线程数上涨，就能发现这类问题；只看耗时看不出来。

## 正则（`regex/`）

自己实现的回溯引擎，支持 JavaScript 的反向引用、前后查找和命名分组。一次求值里的所有匹配共用一份步数预算，恶意的正则会报 `U1004`，不会卡住线程。

## 命令行协议

`jsonata batch` 和 `jsonata ast` 每行一个 JSON，检查脚本都用它：

```
batch 输入 {"id":1,"expr":"a+1","data":{"a":1},"bindings":{},"depth":500,"timelimit":1000,"now":1800000000123}
batch 输出 {"id":1,"result":2} | {"id":1,"undefined":true} | {"id":1,"error":{"code":"T2001","position":3,"token":"+"}}
ast   输入 {"id":1,"expr":"a+1"}
ast   输出 {"id":1,"ast":{...}} | {"id":1,"code":"S0101","position":3,"token":"x"}
```

## 检查方法

| 检查 | 内容 |
|---|---|
| `tools/accept.sh all` | 格式、vet、单元测试、1,916 条语法树、2,030 条官方用例、55 条精度用例 |
| `tools/e2e.mjs`、`tools/e2e-limits.mjs` | 启动真实的 `jsonatad`，检查接口、落盘、限流、超时和退出 |
| `tools/fuzz/eval` | 随机生成表达式，与 jsonata-js 逐条比较；另有恶意表达式 |
| `tools/fuzz/moment`、`regexfmt` | 日期、正则、数字格式与参考实现随机比较 |
| `JSONATA_POISON=1` | 回滚和重置后用垃圾数据覆盖内存，暴露悬空引用 |
