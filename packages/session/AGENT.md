# packages/session Guide

## 职责

- 提供 `SessionStore`、`SessionBackedMsgStore` 和会话 scope 的公开接口。
- 提供 `InMemorySessionStore` 用于联调和测试，提供 `JsonlSessionStore` 用于本地文件落盘。
- 维护 session meta、append-only entry、scope leaf 和 branch 投影。
- 负责把 session 事件投影为消息窗口，但不负责 agent loop、provider 或工具执行。

## 设计约束

- 文件落盘实现保持在本包内，不依赖 agent-core、provider、builtin-tools 或 compact 实现。
- 不依赖 `@shock-agent/agent-core`、`@shock-agent/provider`、`@shock-agent/builtin-tools` 或 compact 实现。
- session 事件以结构化消息为载体，不在本包内解释 provider/tool 语义。
- branch 通过移动 leaf 实现，不删除历史 entry。
- 投影消息窗口时，当前 branch 只从最近一条 `compact_summary` 开始返回。
