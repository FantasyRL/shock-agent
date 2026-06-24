# packages/provider Guide

`packages/provider/` 是 shock-agent 的 LLM provider 薄封装 package。

## 职责

- 基于第三方 LLM SDK 提供最小调用适配。
- 对外暴露可被 agent-core 注入的 LLM client。
- 标准化模型调用结果，隐藏具体 SDK 的返回结构差异。
- 为后续 provider fallback、路由和多模型策略预留边界。

## 设计约束

- 不实现 agent loop、tool execution、compact 或 session 管理。
- 不直接读取 CLI 参数、环境配置或用户目录。
- 不把 provider SDK 类型扩散到 agent-core 的运行语义里。
- 一期只做薄封装，复杂 fallback 策略后续再引入。
