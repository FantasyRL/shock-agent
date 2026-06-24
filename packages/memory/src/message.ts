export type MemoryMessageType = string;

export type MemoryMessageRole = string;

/**
 * MemoryMessage 是存储时信息format后的格式
 */
export interface MemoryMessage {
  /** 事件类型，例如 message、tool_result、compact_summary 或 extension 自定义事件。 */
  readonly type: MemoryMessageType;

  /** 角色来源，例如 system、user、assistant、tool 或 extension 自定义角色。 */
  readonly role: MemoryMessageRole;

  /** 结构化 canonical payload。 */
  readonly msg: unknown;

  /** 派生子 agent 或消息分支时指向父消息。 */
  readonly parent_id?: string;

  /** extension 或上层编排可追加自己的 key/value 字段。 */
  readonly [key: string]: unknown;
}

export type AgentMessageType =
  | "message"
  | "tool_result"
  | "compact_summary"
  | (string & {});

export type AgentMessageRole =
  | "system"
  | "user"
  | "assistant"
  | "tool"
  | "extension"
  | (string & {});

export interface AgentTextContent {
  readonly type: "text";
  readonly text: string;
}

export interface AgentImageContent {
  readonly type: "image";
  readonly data: string | URL;
  readonly mediaType?: string;
}

export type AgentUserContent = AgentTextContent | AgentImageContent;

export interface AgentToolCall {
  /** 模型生成的 tool call id。 */
  readonly id: string;

  /** 模型希望调用的工具名。 */
  readonly name: string;

  /** 模型生成的工具参数。 */
  readonly input: unknown;

  /** provider 是否已经代为执行；一期只保留信息。 */
  readonly providerExecuted?: boolean;

  /** provider 标记的无效 tool call。 */
  readonly invalid?: boolean;

  /** provider 解析 tool call 时产生的错误信息。 */
  readonly error?: unknown;
}

export interface AgentUsage {
  /** 输入 token 数，由 provider 标准化后写入。 */
  readonly inputTokens?: number;

  /** 输出 token 数，由 provider 标准化后写入。 */
  readonly outputTokens?: number;

  /** 总 token 数，由 provider 标准化后写入。 */
  readonly totalTokens?: number;
}

export interface UserMessagePayload {
  /** 用户输入文本。 */
  readonly content: string;

  /** 可选图片内容；memory 不解释其具体来源。 */
  readonly images?: readonly AgentImageContent[];
}

export interface AssistantMessagePayload {
  /** assistant 的纯文本汇总。 */
  readonly text: string;

  /** assistant 的结构化内容块。 */
  readonly content: readonly AgentTextContent[];

  /** assistant 产生的工具调用。 */
  readonly toolCalls: readonly AgentToolCall[];

  /** provider 标准化后的结束原因。 */
  readonly finishReason: string | null;

  /** provider 标准化后的 token 用量。 */
  readonly usage?: AgentUsage;

  /** provider 标准化前的原始消息。 */
  readonly rawMessage?: unknown;
}

export interface ToolResultMessagePayload {
  /** 对应的 tool call id。 */
  readonly toolCallId: string;

  /** 执行的工具名。 */
  readonly toolName: string;

  /** 返回给模型的文本内容块。 */
  readonly content: readonly AgentTextContent[];

  /** 工具用于 UI、日志或 extension 的结构化详情。 */
  readonly details?: unknown;

  /** 是否以错误结果返回给模型。 */
  readonly isError: boolean;

  /** 工具是否要求当前 loop 在本批工具后停止。 */
  readonly terminate?: boolean;
}

export interface CompactionSummary {
  /** 压缩后的摘要文本。 */
  readonly summary: string;

  /** 压缩前 token 数。 */
  readonly tokensBefore?: number;

  /** 压缩后 token 数。 */
  readonly tokensAfter?: number;

  /** compact service 追加的结构化详情。 */
  readonly details?: unknown;
}

export type CompactSummaryMessagePayload = CompactionSummary;

export type AgentMessagePayload =
  | UserMessagePayload
  | AssistantMessagePayload
  | ToolResultMessagePayload
  | CompactSummaryMessagePayload
  | Record<string, unknown>
  | string;

export interface AgentMessage extends MemoryMessage {
  /** memory/store 层使用的事件类型。 */
  readonly type: AgentMessageType;

  /** 消息或事件的角色来源。 */
  readonly role: AgentMessageRole;

  /** 结构化 canonical payload。 */
  readonly msg: AgentMessagePayload;

  /** 派生子 agent 或分支消息的父级标识。 */
  readonly parent_id?: string;

  /** 事件产生时间，毫秒时间戳。 */
  readonly timestamp?: number;

  /** extension 或上层编排追加的自定义字段。 */
  readonly [key: string]: unknown;
}
