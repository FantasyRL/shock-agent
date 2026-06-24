# 消息存储与上下文构造简案

本文描述 agent-core 后续按 Pi 风格调整后的消息链路。目标是让消息持久化、LLM 调用和 compact 边界清晰分离，并尽量保持无 compact 场景下的 KV cache 前缀稳定。

## 设计目标

- MsgStore 保存结构化消息或结构化事件，不保存为 LLM 临时拼接出来的字符串。
- LLM 边界才发生消息转换，agent loop 和 store 内部都使用 canonical message。
- 没有 compact 时，新一轮请求应复用上一轮上下文前缀，只在末尾追加新消息。
- compact 不物理删除历史；它是一个新的边界事件，后续 context builder 通过这个边界重建模型可见上下文。
- provider response、tool result、compact summary 都应保留足够结构，便于后续 debug UI、extension、session tree 和 compact service 使用。

## 参考 Pi 的方式

Pi 的 low-level agent loop 全程使用 `AgentMessage`，只在 LLM 调用边界通过 `convertToLlm` 转换。

Pi 的 `SessionManager.appendMessage(message)` 会把 user、assistant、toolResult 这类普通消息直接写入 session entry。compact summary 和 branch summary 不是伪装成普通 message，而是作为 session 顶层 entry 写入；构造 LLM context 时再把它们转换成模型可见消息。

因此 shock-agent 后续也应避免提前把 provider response 或 tool result 拍扁成 `msg: string`。

## 核心数据形态

MsgStore 中保存的是统一的结构化 `MemoryMessage`，其中 `msg` 是该事件的 canonical payload。

用户消息：

```ts
{
  type: "message",
  role: "user",
  msg: {
    content: "用户输入",
    images?: [...]
  }
}
```

Assistant 消息：

```ts
{
  type: "message",
  role: "assistant",
  msg: {
    text: "...",
    content: [...],
    toolCalls: [...],
    finishReason: "...",
    usage?: {...},
    rawMessage?: unknown
  }
}
```

Tool result 消息：

```ts
{
  type: "tool_result",
  role: "tool",
  msg: {
    toolCallId: "...",
    toolName: "...",
    content: [...],
    details?: unknown,
    isError: boolean,
    terminate?: boolean
  }
}
```

Compact summary 消息或事件：

```ts
{
  type: "compact_summary",
  role: "system",
  msg: {
    summary: "...",
    firstKeptMessageId?: string,
    tokensBefore?: number,
    tokensAfter?: number,
    details?: unknown
  }
}
```

## Context Builder

Context builder 是唯一负责把结构化消息转换为 provider-neutral `LlmMessage[]` 的地方。

转换规则必须确定：

- user message 按 canonical payload 转成 user LLM message。
- assistant message 按保存的 assistant payload 转成 assistant LLM message，不重新从纯文本猜 tool call。
- tool result message 按保存的 tool result payload 转成 tool LLM message。
- compact summary 转成模型可见的 summary message。
- extension/custom message 如果不能明确转换，应由 extension 或上层 provider 给出转换策略。

没有 compact 时，context builder 应保持历史消息顺序不变：

```text
history messages from MsgStore
+ current run pending messages
-> deterministic LlmMessage[]
```

## KV Cache 稳定性

KV cache 命中依赖最终发给 provider 的 system、tools 和 messages 前缀稳定。

后续实现需要满足：

- prompts、skills、tools 的 system prompt 拼接顺序稳定。
- tool 描述和 tool schema 的序列化稳定。
- 历史消息转换结果稳定，不因为再次读取 store 而改变文本、字段顺序或 tool call 结构。
- 当前用户新消息只追加在末尾，不重写旧消息。
- 没有 compact 时不插入新的 summary、统计、时间戳等模型可见内容。

时间戳、session id、debug 信息可以保存在 store 中，但默认不应进入 LLM 可见上下文。

## Compact 边界

CompactService 负责判断是否需要 compact，并负责生成 compact 结果。

agent-core runtime 只做编排：

```text
messages -> compactService.needCompact()
  false -> 原样进入 context builder
  true  -> compactService.compact() -> 使用 compact 后消息进入 context builder
```

CompactOptions 属于 CompactService 的策略配置，例如：

- `triggerThresholdRatio`: 发生阈值，例如 0.9。
- `summarizeThresholdRatio`: 总结阈值，例如 0.8。

runtime 不读取这些 option，也不维护 token counter。具体 token 估算、轻量裁剪、LLM 总结都属于 compact service。

## 后续实现步骤

1. 拆分当前 `message.ts`，避免把 message、run state、tool result、compact summary 混在一个文件。
2. 调整 assistant message 构造逻辑，保存标准化 provider response 的结构化 payload。
3. 调整 tool result message 构造逻辑，保存结构化 tool result payload。
4. 调整 `context.ts`，按 canonical payload deterministic 转换为 `LlmMessage[]`。
5. 增加回归测试：无 compact 时，第二轮请求的旧消息前缀与第一轮产生后的 canonical context 一致。
6. 增加 compact 测试：compact 后 context 从 summary 和 first kept message 重新构造，而不是物理删除旧历史。
