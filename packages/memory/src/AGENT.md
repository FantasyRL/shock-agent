# memory src Guide

## 职责

- `message.ts` 定义 canonical `AgentMessage` 与相关 payload 类型。
- `index.ts` 定义 `MsgStoreScope`、`MsgStore` 并实现 `InMemoryMsgStore`。
- `index.test.ts` 覆盖 scope 隔离和只读副本行为。

## 设计约束

- `src/` 只提供公开类型、内存实现和最小测试，不实现 SessionStore 或持久化。
- 不做长期 memory、向量检索、RAG 或上下文注入。
- `MsgStore` 只处理结构化消息数组，不解释 compact、tool 或 provider 的具体策略。
- `MemoryMessage` 保留开放字段给 extension 追加 key/value，但 memory 层不解释这些字段。
