# packages/agent-core Guide

## 职责

- 提供 `AgentRuntime` 作为单个 agent 实例的运行时对象。
- 执行低层 agentic loop 编排。
- 定义 core 内部运行时 scope、tool call/result、compact summary、run/step 结果类型。
- 复用 `@shock-agent/provider` 的 LLM 调用 contract。
- 复用 `@shock-agent/memory` 的消息存储 contract。
- 复用 `@shock-agent/session` 的 session scope contract。
- 复用 Pi 的 `AgentTool` 协议，并提供最小 tool runtime orchestration。
- 实现 context builder。
- 定义 compact/token 的外部能力接口和触发判断。
- 将 tool result 转写为结构化消息。

## 设计约束

- `AgentRuntime` 保持小，不直接依赖 CLI、文件路径配置或 UI。
- 内部消息不得直接等同于 provider 消息。
- 所有副作用通过 Provider、Tool、MsgStore、CompactService 等边界进入。
- 不引用 `@shock-agent/builtin-tools`；默认 tool/skill set 由上层注入。
- runtime 只接收显式 `scope`，不保留旧 `sessionId` 入参兼容。
- agent loop 不维护固定轮数上限；由模型无 tool call、工具终止或外部取消自然结束。
