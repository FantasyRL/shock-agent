# packages/memory Guide

## 职责

- 提供 `MsgStore` 和 `MsgStoreScope`，作为 agent-core 外部的结构化消息存储边界。
- 提供 `InMemoryMsgStore`，用于按 `sessionId + agentId` 做进程内消息隔离。
- 定义 memory package 使用的 canonical 消息类型。

## 设计约束

- memory 只负责消息 contract 和存储接口，不实现 SessionStore、长期 memory、RAG 或持久化。
- `MsgStoreScope` 是消息隔离边界，调用方必须显式提供 `sessionId` 和 `agentId`。
- `AgentMessage` 是 store contract；memory 不依赖 provider，也不负责转换为 LLM 消息。
- memory 能被 session 等上层包复用，但自身不感知 session 事件投影策略。
