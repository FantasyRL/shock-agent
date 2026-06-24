# provider src Guide

`src/` 存放 provider package 的公开类型、SDK adapter 和归一化逻辑。

## 职责

- `index.ts` 只做公开导出，不承载实现逻辑。
- `types.ts` 定义 provider-neutral 的 `LlmClient` 调用 contract，供 agent-core 直接复用。
- `ai_sdk_client.ts` 实现 Vercel AI SDK 的最小 adapter。
- `ai_sdk_normalize.ts` 把 SDK 返回的文本、tool calls、finish reason、usage 归一化。
- `message.ts` 提供带图片 user message 的轻量构造函数。

## 设计约束

- 只做 LLM 调用和 tool call 解析，不执行工具调用。
- 不在这里实现重试、fallback、模型选择或 agent loop。
- 不把具体 SDK 的消息类型作为 agent-core 的运行时契约；SDK adapter 自己负责转换。
