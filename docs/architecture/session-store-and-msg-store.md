# SessionStore 与 MsgStore 设计简案

本文描述一期引入 session 层后的存储边界。目标是让 `AgentRuntime` 继续只面对当前 agent 的消息视图，同时为后续多 agent、回退、分支和 compact 事件保留稳定的事实源。

## 核心结论

`SessionStore` 是宏观会话事实源，`MsgStore` 是 runtime 可见的消息投影视图。

依赖方向固定为：

```text
AgentRuntime
  -> MsgStore
      -> SessionBackedMsgStore
          -> SessionStore
```

`AgentRuntime` 不直接依赖 `SessionStore`，也不关心 session 的物理存储形态。这样 agent loop 可以保持单 agent 编排能力，session tree、branch、compact 边界和多 agent 消息流都留在外部 store 层处理。

## SessionStore 职责

`SessionStore` 管一个 session 的完整事实，而不是只管一组消息。

它负责：

- 保存 session 元信息，例如 `sessionId`、创建时间、更新时间。
- 保存 append-only 的 session entry。
- 维护每个 agent 消息流的当前 leaf。
- 支持从某个 entry 回退或切出新分支。
- 保存 compact summary、branch、extension 等非普通消息事件。

一期提供内存版本和 JSONL 文件落盘版本。落盘时，一个 session 对应一组文件，例如 `<session-id>.jsonl` 和 `<session-id>.meta.json`，但这属于持久化实现细节，不应该暴露给 `AgentRuntime`。

## MsgStore 职责

`MsgStore` 管 `AgentRuntime` 当前需要读取和追加的 `AgentMessage`。

它负责：

- 按 scope 追加本次 run 产生的新消息。
- 按 scope 读取当前 agent 可见的上下文窗口。
- 在读取时处理 compact 边界，从最近一次有效 `compact_summary` 开始投影消息。

`MsgStore` 不负责创建 session、列出 session、管理分支 UI，也不执行 compact。它只是 runtime 与 session 事实源之间的消息视图接口。

## Scope

多 agent 会话下，单独的 `sessionId` 不足以定位消息流，因此 store 读写需要使用 scope。

一期 scope 至少包含：

```ts
interface MsgStoreScope {
  readonly sessionId: string;
  readonly agentId: string;
}
```

默认 `agentId` 为 `"main"`。子 agent、派生 agent 或后续 extension 可以使用不同 `agentId`，从而在同一个 session 内隔离消息流。

`AgentRuntimeOptions` 使用 `scope` 初始化 runtime：

```ts
new AgentRuntime({
  scope: {
    sessionId: "session-a",
    agentId: "main",
  },
  llmClient,
  msgStore,
});
```

`AgentRunResult` 继续返回 `sessionId`，并返回 `agentId`，便于上层 CLI、RPC 或 manager 关联当前运行结果。

## Compact 事件

Compact 的结果最终应作为事件追加，而不是物理删除历史。

推荐流程：

```text
compactService.needCompact()
  -> compactService.compact()
  -> append compact_summary entry/message
  -> 后续 MsgStore.listMessages(scope) 从最近 compact_summary 开始投影
```

这样完整历史仍在 `SessionStore` 中，runtime 只看到 compact 后的上下文窗口。后续要做 debug UI、回退到 compact 前、重新总结，都可以基于 session entry 重建。

## 一期边界

一期实现：

- `MsgStoreScope`。
- scope 化的 `MsgStore` 与 `InMemoryMsgStore`。
- 内存版 `SessionStore`。
- JSONL 文件版 `SessionStore`。
- `SessionBackedMsgStore`。
- `AgentRuntime` 改为通过 `scope` 读写消息。

一期不实现：

- session 目录结构。
- 长期 memory、RAG、snapshot。
- extension 执行。
- manager、CLI、RPC、事件订阅。

## 后续演进

后续可以在不修改 `AgentRuntime` 的前提下演进 session 层：

- 在上层组合层按运行环境选择 `InMemorySessionStore` 或 `JsonlSessionStore`。
- 增加 session tree 的 UI 查询接口。
- 增加按 entry 回退、从某轮切分支、派生子 agent。
- 增加 compact 前后上下文对比和 summary 重算。
- 增加 extension 自定义 entry 的持久化与查询。
