# agent-core src Guide

## 职责

- `runtime.ts` 定义 `AgentRuntime`，负责单个 agent 实例的 loop 编排和能力集合更新。
- `model.ts` 定义 run/step 结果和 runtime scope 类型。
- `message.ts` 负责把用户输入、provider response、tool result 转写为结构化 `AgentMessage`。
- `llm.ts` 从 `@shock-agent/provider` 复用 LLM client contract。
- `context.ts` 负责把 prompts、skills、tools、history、current message 组装成 LLM 上下文。
- `tool.ts` 复用 Pi `AgentTool` 协议，定义 core 侧 `ToolExecutionResult`，并提供最小 tool call 执行入口。
- `prompt.ts`、`skills.ts` 只做 prompt/skill 的轻量类型和格式化。
- `compact.ts` 只定义外部 compact service 接口和策略配置类型，不提供具体 compact 或 token 预算实现。
- `index.ts` 只做公开导出。

## 设计约束

- agent-core 一期只实现 `AgentRuntime`，不实现 `AgentManager`。
- `scope` 是 runtime 必传参数，必须同时包含 `sessionId` 和 `agentId`。
- `parentId` 是 runtime 可选参数，用于派生子 agent 或分支消息关联。
- 不在 core 内实现 CLI、RPC、IPC、事件订阅或 extension runtime。
- 不在 core 内实现具体 provider、memory store、compact service 或 builtin tools。
- 消息存储接口和 `AgentMessage` 直接引用 `@shock-agent/memory`，不要在 core 内重复定义。
- compact 产生的 `compact_summary` 需要作为结构化消息参与投影和后续上下文构造。
- 不引用 `@shock-agent/builtin-tools`；默认 tool/skill set 由上层注入。
- `tools`、`skills`、`prompts` 的更新只能通过 runtime 的 update 方法完成。
- agent loop 不维护固定轮数上限；由模型无 tool call、工具终止或外部取消自然结束。
- compact 是否触发由 `CompactService.needCompact` 判断，core 不维护 token counter，也不读取 compact option。
