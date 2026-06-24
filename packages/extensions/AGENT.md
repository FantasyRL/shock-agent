# packages/extensions Guide

`packages/extensions/` 是后续扩展系统。

## 职责

- 管理插件/extension 的加载。
- 支持被动 extension 注入 tools、skills、prompt snippets。
- 支持主动 extension 通过 AgentService 调用 agent。
- 支持 hooks。
- 支持外部入口，如 bot、IDE、workflow。

## 一期状态

一期不实现 extension runtime。

但 AgentCore 的 tools、skills、context builder、future AgentService 都要为 extension 留出边界。

## 后续 extension 类型

- 被动式 extension：注册 tool、skill、资源或 prompt。
- 主动式 extension：主动调用 AgentService，拥有自己的 session 或任务入口。

## 设计约束

- extension 不应该直接侵入 AgentLoop。
- 主动 extension 后续应通过 AgentService/RPC 调用 AgentManager。
- hook 需要有明确生命周期和错误边界。
