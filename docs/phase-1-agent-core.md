# 一期 AgentCore 实现方案

## 目标

一期目标是先做出 shock-agent 的最小可用 TypeScript AgentCore。

它应该能完成：

- 管理一个本地会话
- 调用 LLM
- 执行工具调用
- 加载 skill
- 在上下文过长时 compact
- 通过最小 CLI 运行

参考方向：

- 参考 Pi：核心循环保持小，`AgentManager` 负责会话级协调，内部消息和 LLM 消息分离。
- 参考 CCB：为后续权限、上下文预算、MCP、skill、sub-agent、RPC/API 预留架构位置。

## 一期非目标

一期暂不实现：

- 事件订阅
- TUI / React Ink 交互界面
- daemon 模式
- 本地 RPC / IPC server
- HTTP API
- MCP runtime
- sub-agent
- 完整权限模型
- 长期 memory / RAG
- browser / computer use
- telemetry / observability 平台

CLI 在一期直接 in-process 调用 `AgentManager`，不经过 RPC 或 API。

## 总体分层

项目必须采用 TypeScript monorepo。

`packages/*` 是 npm workspace/package 边界；`common/model/service/infra` 是 package 内部的代码分层，不是根目录分层。

根目录只放 workspace 级配置、文档和脚本，不放业务 `src/`，也不创建顶层业务 `common/`、`service/`、`infra/`。

TypeScript / Node 生态里的 package 通常指 npm package，不是 Java package 那种纯命名空间。每个 `packages/*` 都应该有自己的 `package.json`、package name、依赖声明和 `exports` 边界。包内的 `src/common`、`src/model`、`src/service`、`src/infra` 只是该 package 内部实现分层。

一期运行链路：

```text
CLI
  调用
packages/cli
  调用
packages/agent-core/src/service/AgentManager
  管理 session / model / tools / skills / compact
packages/agent-core/src/loop 或 src/service 内部 loop 编排
  调 LLM，处理 tool call，产生新消息
packages/agent-core/src/infra
  Provider / SessionStore 等具体基础设施实现
packages/builtin-tools
  提供内置工具，由 CLI 或组合层注册给 agent-core
```

`AgentLoop` 应该尽量保持纯粹，只关心一次 agent loop 怎么跑。

`AgentManager` 是更外层的会话级 API，负责把 session、context、tools、skills、provider、compact 组合起来，因此更适合放在 `packages/agent-core/src/service/`。

`AgentMessage`、`ToolResult`、`SessionEntry`、`ModelRef` 这类核心数据结构应放在 `packages/agent-core/src/model/`，不要放到 `src/infra/`。`infra` 只表达外部依赖实现和适配层。

## 规划目录结构

目录只描述职责，不提前锁死具体文件名。

```text
shock-agent/
  docs/
    设计文档、阶段方案、架构说明

  packages/
    TypeScript monorepo 的 workspace package 集合。
    每个一级子目录都是一个 npm package 边界。
    package 之间通过 package name 和 exports 依赖，不跨包偷用内部实现。

    agent-core/
      Agent 核心运行时 package。
      包内按 src/common、src/model、src/service、src/infra 分层。
      AgentManager 放在 src/service。
      AgentMessage、ToolResult、SessionEntry、ModelRef 等核心数据结构放在 src/model。
      provider client、JSONL store 等具体实现放在 src/infra。

    builtin-tools/
      内置工具 package。
      一期包含 read、write、edit、bash、rg。
      依赖 agent-core 的 tool contract，实现具体副作用。
      后续可以加入 web、git、lsp、mcp adapter 等工具。

    cli/
      命令行入口 package。
      一期直接调用 agent-core 的 AgentManager。
      负责把 builtin-tools 注册进 AgentManager，不做 daemon，不做 RPC。

    transports/
      后续通信层。
      用于放 direct service、JSON-RPC、stdio、Unix socket、HTTP、SSE、
      WebSocket 等适配器。一期只预留目录，不实现。

    permissions/
      后续权限系统。
      用于放 permission mode、allow/deny/ask 规则、project trust、
      bash 风险分类、路径权限等。一期只预留。

    mcp/
      后续 MCP 接入层。
      用于 MCP client、MCP tool adapter、MCP resource adapter。
      一期不实现。

    extensions/
      后续扩展系统。
      用于 hooks、插件、主动/被动 extension、外部入口等。
      一期不实现。

    memory/
      后续记忆系统。
      用于 working memory、episodic memory、knowledge memory、
      memory search 等。一期不实现。

  scripts/
    开发、构建、smoke test 脚本。
```

## 阶段演进

### Phase 1: AgentCore MVP

实现最小本地核心：

- `AgentManager`
- `AgentLoop`
- provider 抽象
- 内部消息模型
- builtin tools
- skill loader
- JSONL session store
- basic compact
- 最小 CLI

### Phase 2: Context Engineering

增强上下文管理：

- token budget
- tool result budget
- microcompact
- reactive compact
- prompt-too-long 恢复
- cache-friendly prompt layout
- context inspection

### Phase 3: Permissions and Safety

补齐本地安全边界：

- permission mode
- allow / deny / ask 规则
- project trust
- bash 命令风险分类
- 路径权限
- plan / read-only 模式

### Phase 4: Skills, Commands, MCP

扩展 agent 能力入口：

- skill frontmatter
- skill invocation
- slash command
- prompt template
- MCP tools
- MCP resources
- dynamic tool discovery

### Phase 5: Memory and Knowledge

加入持久上下文：

- project memory
- user memory
- episodic memory
- local index/search
- optional RAG adapter

### Phase 6: Sub-Agents, Transports, UI

加入更大的编排能力：

- Agent tool
- background task
- session fork
- local JSON-RPC over stdio / Unix socket
- daemon mode
- HTTP / SSE / WebSocket API
- TUI 或 Web UI

## 一期核心模块

### AgentManager

`AgentManager` 是一期最重要的对外 API。

它负责：

- 创建或恢复 session
- 管理当前 model
- 管理 active tools
- 加载 skills
- 构造 system prompt
- 从 session 构造 context
- 调用 `AgentLoop`
- 把新消息写回 session
- 执行 compact
- abort 当前运行

一期不做事件订阅，所以 `AgentManager` 暂时不需要 `subscribe()`。

目录归属：`packages/agent-core/src/service/`。

原因：`AgentManager` 是应用服务/编排层，不是底层 infra adapter。它组合 agent-core 内部的 AgentLoop、SessionStore、ToolRegistry、Provider、Skill、Compact 等能力。

建议 API：

```ts
interface AgentManager {
  prompt(input: AgentInput, options?: PromptOptions): Promise<AgentRunResult>;
  resume(sessionId: string): Promise<void>;
  compact(options?: CompactOptions): Promise<CompactResult>;
  abort(): Promise<AbortResult>;
  getSession(): Promise<SessionMetadata>;
  getMessages(): Promise<AgentMessage[]>;
  setModel(model: ModelRef): Promise<void>;
  setActiveTools(toolNames: string[]): Promise<void>;
}
```

### AgentLoop

`AgentLoop` 是低层循环，不直接关心 session 存在哪里，也不关心 CLI 怎么展示。

目录归属：`packages/agent-core/src/service/` 或 `packages/agent-core/src/loop/`。

基本流程：

```text
接收当前上下文
调用 context transform
把 AgentMessage 转成 LLM message
请求 LLM
得到 assistant message
如果没有 tool call，结束
如果有 tool call，执行工具
把 tool result 放回上下文
继续下一轮
```

一期需要支持：

- LLM streaming 的内部消费
- tool call 解析
- tool 参数校验
- sequential / parallel tool execution
- abort signal
- provider/tool 错误转成消息

建议核心配置：

```ts
interface AgentLoopConfig {
  model: ModelRef;
  provider: ProviderClient;
  tools: AgentTool[];
  systemPrompt: string;
  convertToLlm: (messages: AgentMessage[]) => LlmMessage[];
  transformContext?: ContextTransform;
  toolExecutionMode?: "sequential" | "parallel";
  signal?: AbortSignal;
}
```

### Message Model

一期必须区分内部消息和 provider 消息。

目录归属：`packages/agent-core/src/model/`。

内部使用 `AgentMessage`，只有真正调用模型前才转换成 `LlmMessage`。

这样做的原因：

- compact summary 不是普通用户消息，但需要被模型看到
- tool result 需要保留结构化 details，但不一定都发给模型
- session 里后续会有 UI-only / extension-only 消息
- 不同 provider 的消息格式不一致

一期核心消息类型：

```ts
type AgentMessage =
  | UserAgentMessage
  | AssistantAgentMessage
  | ToolResultAgentMessage
  | CompactSummaryAgentMessage
  | CustomAgentMessage;
```

其中：

- `user`：用户输入
- `assistant`：模型输出，包含 text / thinking / toolCall
- `toolResult`：工具调用结果
- `compactSummary`：历史压缩摘要
- `custom`：内部或扩展消息，默认不一定对模型可见

### Provider

一期先实现一个 provider 抽象，具体 provider 可以先做 OpenAI-compatible。

目录归属：

- provider 抽象放在 `packages/agent-core/src/model/` 或 `packages/agent-core/src/service/`
- OpenAI-compatible 这类具体实现放在 `packages/agent-core/src/infra/`

核心职责：

- 接收 `LlmContext`
- 发起 stream 或 complete 请求
- 解析文本增量
- 解析 tool call
- 解析 usage
- 处理 timeout / abort
- 统一错误结构

建议接口：

```ts
interface ProviderClient {
  stream(
    model: ModelRef,
    context: LlmContext,
    options: ProviderRequestOptions,
  ): AsyncIterable<ProviderStreamEvent>;

  complete(
    model: ModelRef,
    context: LlmContext,
    options: ProviderRequestOptions,
  ): Promise<AssistantAgentMessage>;
}
```

### Tool System

工具是 AgentCore 的副作用边界。

目录归属：

- tool 抽象放在 `packages/agent-core/src/model/`
- tool registry / executor 放在 `packages/agent-core/src/service/`
- builtin tool 实现放在 `packages/builtin-tools`

一期工具定义需要包含：

- name
- description
- input schema
- execution mode
- execute 函数
- result 协议

建议接口：

```ts
interface AgentTool<TInput = unknown, TDetails = unknown> {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  executionMode?: "sequential" | "parallel";
  prepareArguments?: (raw: unknown) => TInput;
  execute(input: TInput, context: ToolContext): Promise<ToolResult<TDetails>>;
}

interface ToolResult<TDetails = unknown> {
  content: AgentContent[];
  details?: TDetails;
  isError?: boolean;
  terminate?: boolean;
}
```

一期内置工具：

- `read`
- `write`
- `edit`
- `bash`
- `rg`

一期不做完整权限系统，也不在 `ToolContext` 中放 preflight。Phase 3 再在 tool executor 或权限包中补权限入口。

### Session

一期采用 JSONL event sourcing。

目录归属：

- session entry、session 抽象放在 `packages/agent-core/src/model/`
- JSONL store 作为具体持久化实现放在 `packages/agent-core/src/infra/`

session 是 append-only 的事件流，同时支持 `parentId`，为后续 session tree / fork 预留空间。

一期 entry 类型：

- `message`
- `compaction`
- `model_change`
- `active_tools_change`
- `session_info`

核心结构：

```ts
interface SessionEntryBase {
  id: string;
  parentId: string | null;
  timestamp: string;
  type: string;
}

interface MessageEntry extends SessionEntryBase {
  type: "message";
  message: AgentMessage;
}

interface CompactionEntry extends SessionEntryBase {
  type: "compaction";
  summary: string;
  firstKeptEntryId: string;
  tokensBefore: number;
  details?: {
    readFiles?: string[];
    modifiedFiles?: string[];
  };
}
```

默认存储位置：

```text
~/.shock-agent/sessions/<project-hash>/<session-id>.jsonl
~/.shock-agent/sessions/<project-hash>/<session-id>.meta.json
```

### Context Builder

`ContextBuilder` 负责把各种来源组装成模型可见上下文。

目录归属：`packages/agent-core/src/service/`。

一期上下文来源：

- base system prompt
- 当前 cwd / project 信息
- active tool descriptions
- available skills
- session messages
- compact summary

system prompt 建议保持稳定顺序：

```text
基础身份与行为
工具使用规则
skill 使用规则
available skills
项目上下文
动态提醒
```

稳定内容放前，动态内容放后，方便后续利用 prompt cache。

### Skill

一期只做被动 skill。

目录归属：`packages/agent-core/src/service/` 和 `packages/agent-core/src/infra/`。

加载路径：

```text
~/.shock-agent/skills/**/SKILL.md
<project>/.shock-agent/skills/**/SKILL.md
```

核心结构：

```ts
interface Skill {
  name: string;
  description: string;
  filePath: string;
  content: string;
  disableModelInvocation?: boolean;
}
```

一期 system prompt 只暴露 skill 的摘要和路径：

```xml
<available_skills>
  <skill>
    <name>code-review</name>
    <description>Use when reviewing code.</description>
    <location>/abs/path/to/SKILL.md</location>
  </skill>
</available_skills>
```

模型判断任务匹配 skill 后，再通过 `read` 工具读取完整 `SKILL.md`。

### Compact

一期 compact 要简单，但要保证结构正确。

目录归属：`packages/agent-core/src/service/`。

流程：

```text
估算当前 context tokens
超过阈值时触发 compact
找到合法切点
总结旧消息
写入 compaction entry
后续 context = compact summary + 保留的新消息
```

一期 compact 规则：

- 优先在 user turn 边界切
- 不保留孤立的 `toolResult`
- 不保留缺少结果的 assistant `toolCall`
- 最近几轮完整保留
- 如果必须拆一个很大的 turn，需要单独总结被丢弃的 prefix

token 估算一期可以先用：

```ts
estimatedTokens = Math.ceil(characterCount / 4);
```

### Minimal CLI

一期 CLI 直接调用 `AgentManager`。

建议命令：

```bash
shock-agent "inspect this project"
shock-agent --resume <sessionId> "continue"
shock-agent --compact <sessionId>
shock-agent --list-sessions
```

一期 CLI 需要做：

- 加载配置
- 解析模型
- 创建 `AgentManager`
- 调用 `prompt`
- 打印 assistant 输出
- 打印工具执行摘要
- 写入 session

## 后续通信方式

一期不做 RPC/IPC/API，但核心设计应为后续留出 `AgentService` 边界。

推荐演进：

```text
Phase 1: CLI in-process 调 AgentManager
Phase 2: 定义 AgentService 接口
Phase 3: JSON-RPC over stdio，用于插件、编辑器、子进程
Phase 4: JSON-RPC over Unix socket / named pipe，用于本地 daemon
Phase 6: HTTP / SSE / WebSocket，用于远程控制或 Web UI
```

这里需要区分：

- RPC 是调用协议
- IPC 是本地传输方式
- HTTP/WebSocket 是远程或 Web 传输方式

所以后续优先方向不是直接做 HTTP API，而是先抽象 `AgentService`，再接本地 JSON-RPC/IPC。远程 API 可以更晚再加。

## 一期评审问题

实现前建议重点评审这些点：

- `AgentManager` 作为一期核心入口是否合适？
- 一期不做事件订阅是否确认？
- 一期是否先支持 OpenAI-compatible provider？
- `edit` 工具一期用 exact replace 还是 patch/diff？
- `bash` 是否默认启用？
- compact 是自动触发、手动触发，还是两者都支持？
- session JSONL 的目录结构是否合适？
- skill 路径是否采用 home + project 两级？
- 后续 `AgentService` 是否足够承载 RPC/IPC/API？
