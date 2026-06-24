# docs Guide

`docs/` 存放 shock-agent 的设计文档、阶段方案和架构说明。

## 职责

- 记录产品与工程决策。
- 描述阶段性实现计划。
- 解释核心架构边界。
- 给后续实现提供评审材料。

## 当前内容

- `phase-1-agent-core.md`: 一期 AgentCore 实现方案，包含目标、非目标、目录职责、阶段演进、核心模块和数据结构。
- `architecture/`: 后续拆分更细的架构文档。
- `architecture/message-store-and-context.md`: 消息存储、LLM 边界转换、compact 边界和 KV cache 稳定性简案。
- `architecture/session-store-and-msg-store.md`: SessionStore、MsgStore、scope、多 agent 消息流和 compact 事件边界简案。

## 约束

- 文档优先使用中文。
- 架构文档描述职责和边界，不要过早锁死每个文件名。
- 阶段方案需要明确什么做、什么不做。
