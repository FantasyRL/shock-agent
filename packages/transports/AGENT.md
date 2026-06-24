# packages/transports Guide

`packages/transports/` 是后续通信层预留目录。

## 职责

- 定义 `AgentService` 边界。
- 提供不同传输方式对同一套 AgentService 的适配。
- 支持本地和远程调用 AgentCore。

## 预期传输方式

- direct in-process service
- JSON-RPC over stdio
- JSON-RPC over Unix socket / named pipe
- HTTP API
- SSE streaming
- WebSocket

## 一期状态

一期不实现 transport。CLI 直接调用 `AgentManager`。

## 演进顺序

推荐顺序：

1. 定义 `AgentService`
2. JSON-RPC over stdio
3. Unix socket / named pipe daemon
4. HTTP / SSE / WebSocket

## 设计约束

- RPC 是调用协议，IPC 是本地传输方式，HTTP/WebSocket 是远程或 Web 传输方式。
- 不要让 transport 逻辑污染 `packages/agent-core/` 的 AgentLoop。
