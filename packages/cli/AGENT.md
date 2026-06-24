# packages/cli Guide

`packages/cli/` 是 shock-agent 的命令行入口。

## 职责

- 解析命令行参数。
- 加载本地配置。
- 解析模型和 provider。
- 创建并调用 `AgentManager`。
- 注册 `packages/builtin-tools/` 提供的内置工具。
- 打印 assistant 输出和工具执行摘要。
- 支持 session resume、compact、list。

## 一期命令

建议一期支持：

```bash
shock-agent "inspect this project"
shock-agent --resume <sessionId> "continue"
shock-agent --compact <sessionId>
shock-agent --list-sessions
```

## 一期边界

- CLI 直接 in-process 调用 `AgentManager`。
- 不启动 daemon。
- 不通过 RPC/IPC。
- 不提供 HTTP API。
- 不做完整 TUI。

## 后续方向

后续 CLI 可以变成 thin client，通过 local JSON-RPC over stdio 或 Unix socket 调用本地 daemon。
