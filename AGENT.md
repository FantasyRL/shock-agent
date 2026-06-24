# shock-agent Workspace Guide

shock-agent 是一个本地 TypeScript Agent 项目，目标是探索 harness engineering。

## 架构原则

- AgentCore 优先，UI、RPC、MCP、memory、sub-agent 都是后续演进。
- 一期 CLI 直接 in-process 调用 `AgentManager`，不做 daemon、RPC、HTTP API。
- 核心边界保持清晰：`AgentManager` 管会话级协调，`AgentLoop` 管单次循环，Provider/Tool/Session/Skill/Compact 是独立能力边界。
- 内部消息模型和 provider 消息模型必须分离，只在调用 LLM 前转换。
- JSONL session store 使用 append-only event sourcing，并保留 `parentId` 以支持后续 fork/tree。
- 本仓库必须按 TypeScript monorepo 组织。`packages/*` 是 npm workspace/package 边界；`common/model/service/infra` 是每个 package 内部的代码分层。
- 根目录不放业务 `src/`，也不把 `common/`、`service/`、`infra/` 当顶层代码目录使用。

## 目录职责

- `docs/`: 设计文档、阶段方案、架构说明。
- `packages/`: TypeScript monorepo 的 workspace package 集合。
- `packages/agent-core/`: Agent 核心运行时 package。
- `packages/builtin-tools/`: 内置工具 package。
- `packages/cli/`: 命令行入口 package。
- `packages/transports/`: 后续 RPC/IPC/API 传输 package。
- `packages/permissions/`: 后续权限系统 package。
- `packages/mcp/`: 后续 MCP 接入 package。
- `packages/extensions/`: 后续扩展系统 package。
- `packages/memory/`: 后续记忆系统 package。
- `scripts/`: 开发、构建、smoke test 脚本。

## 包内分层

TypeScript 里的 package 通常指一个 npm package：它有自己的 `package.json`、依赖声明、构建入口和 exports 边界。monorepo 下每个 `packages/*` 都是一个 workspace package。

每个 package 内部按需要使用以下分层：

- `src/common/`: 包内通用常量、错误、Result、ID、轻量工具函数。保持无副作用。
- `src/model/`: 核心数据结构、schema、contract。
- `src/service/`: 逻辑编排层。`AgentManager` 属于 `packages/agent-core/src/service/`。
- `src/infra/`: 外部依赖实现和适配层，如 provider client、JSONL store、shell executor。

## 一期范围

一期只实现 AgentCore MVP：

- `AgentManager`
- `AgentLoop`
- provider 抽象
- 内部消息模型
- builtin tools
- skill loader
- JSONL session store
- basic compact
- 最小 CLI
