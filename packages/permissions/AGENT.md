# packages/permissions Guide

`packages/permissions/` 是后续权限与安全系统。

## 职责

- 定义 permission mode。
- 管理 allow / deny / ask 规则。
- 判断工具调用是否允许执行。
- 支持 project trust。
- 支持 bash 风险分类。
- 支持路径权限。
- 支持 plan / read-only 模式。

## 一期状态

一期不实现完整权限系统。

但 `packages/agent-core/` 的 tool execution 应保留 preflight 入口，后续权限系统接入该入口。

## 预期能力

- `default`
- `plan`
- `acceptEdits`
- `bypass`
- command rule
- path rule
- tool name rule
- project trust rule

## 设计约束

- 权限判断必须发生在工具执行前。
- 被拒绝的工具调用应该生成 synthetic tool result，让模型知道调用被拒绝。
- 权限系统不应直接依赖 CLI UI，UI 只是 permission prompt 的一种实现。
