# packages/builtin-tools Guide

`packages/builtin-tools/` 存放 shock-agent 对 Pi coding agent 工具与 skills 的默认封装。

## 职责

- 复用 `@earendil-works/pi-coding-agent` 提供的 coding tools。
- 对外提供 `createDefaultToolSet()` / `defaultToolSet`，由 CLI、RPC 或组合层注册到 `AgentManager`。
- 对外提供 `createDefaultSkillsSet()` / `defaultSkillsSet`，统一加载 Pi 兼容 skills。
- 作为 shock-agent 与 Pi tool/skill API 的薄适配层，不承载 agent loop 或 session 管理。

## 设计约束

- 不在本包重新定义一套工具协议，工具接口以 Pi 暴露的 `AgentTool` 为准。
- 不在本包维护自研 read/write/edit/bash/grep 实现，优先直接引用 Pi 的实现。
- 本包只做默认集合、命名稳定性和少量参数适配。
