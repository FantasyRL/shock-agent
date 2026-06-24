import type { CoreAssistantMessage, DataContent } from "ai";

/**
 * provider 包先在外部定义最小调用 contract，等 agent-core 后续统一收口。
 */
export interface LlmGenerateOptions {
  /** 本次请求使用的 system prompt，由 agent-core 的 context builder 生成。 */
  readonly system?: string;

  /** provider-neutral 的消息上下文；具体 SDK adapter 负责转换成自身格式。 */
  readonly messages: readonly LlmMessage[];

  /** 本轮可用工具集合；provider 只负责暴露给模型，不负责执行。 */
  readonly tools?: readonly unknown[];

  /** 上层取消信号。 */
  readonly abortSignal?: AbortSignal;

  /** 最大输出 token 数。 */
  readonly maxOutputTokens?: number;

  /** 采样温度。 */
  readonly temperature?: number;
}

export type LlmMessage = LlmSystemMessage | LlmUserMessage | LlmAssistantMessage | LlmToolMessage;

export interface LlmSystemMessage {
  /** system role 用于承载 prompt/skill/tool 描述。 */
  readonly role: "system";

  /** 发送给模型的 system 文本。 */
  readonly content: string;
}

export interface LlmUserMessage {
  /** 用户消息。 */
  readonly role: "user";

  /** 用户文本内容。 */
  readonly content: string;

  /** 可选图片内容。 */
  readonly images?: readonly LlmImagePart[];
}

export interface LlmAssistantMessage {
  /** assistant 历史回复。 */
  readonly role: "assistant";

  /** assistant 纯文本汇总。 */
  readonly text: string;

  /** assistant 结构化内容块。 */
  readonly content: readonly LlmTextBlock[];

  /** assistant 产生的工具调用。 */
  readonly toolCalls?: readonly LlmToolCall[];

  /** provider 标准化后的结束原因。 */
  readonly finishReason?: string | null;

  /** provider 标准化后的 token 用量。 */
  readonly usage?: LlmUsage;
}

export interface LlmToolMessage {
  /** 工具执行结果消息。 */
  readonly role: "tool";

  /** 工具结果内容块。 */
  readonly content: readonly LlmTextBlock[];

  /** 对应模型发出的 tool call id。 */
  readonly toolCallId: string;

  /** 对应工具名。 */
  readonly toolName: string;

  /** 是否以错误结果返回给模型。 */
  readonly isError?: boolean;
}

export interface LlmUsage {
  /** 输入 token 数，由具体 provider 归一化后填充。 */
  readonly inputTokens?: number;

  /** 输出 token 数，由具体 provider 归一化后填充。 */
  readonly outputTokens?: number;

  /** 总 token 数，由具体 provider 归一化后填充。 */
  readonly totalTokens?: number;
}

export interface LlmTextBlock {
  /** 文本内容块。 */
  readonly type: "text";

  /** 文本内容。 */
  readonly text: string;
}

export interface LlmImagePart {
  /** 图片数据或 URL。 */
  readonly data: DataContent | URL;

  /** 图片 MIME 类型。 */
  readonly mediaType?: string;
}

export interface LlmToolCall {
  /** provider 返回的 tool call id。 */
  readonly id: string;

  /** 需要执行的工具名。 */
  readonly name: string;

  /** 工具入参，保持 unknown，执行前交给 tool runtime 处理。 */
  readonly input: unknown;

  /** provider 是否已经代为执行；一期只保留信息。 */
  readonly providerExecuted?: boolean;

  /** provider 标记的无效 tool call。 */
  readonly invalid?: boolean;

  /** provider 解析 tool call 时产生的错误信息。 */
  readonly error?: unknown;
}

export interface LlmNormalizedResponse {
  /** provider 返回给 agent-core 的角色固定为 assistant。 */
  readonly role: "assistant";

  /** assistant 纯文本输出。 */
  readonly text: string;

  /** assistant 结构化内容块。 */
  readonly content: readonly LlmTextBlock[];

  /** 模型请求执行的 tool calls；provider 不执行它们。 */
  readonly toolCalls: readonly LlmToolCall[];

  /** provider 标准化后的结束原因。 */
  readonly finishReason: string | null;

  /** provider 标准化后的用量统计。 */
  readonly usage?: LlmUsage;

  /** 原始 SDK assistant message，供调试或日志使用。 */
  readonly rawMessage?: CoreAssistantMessage;
}

export interface LlmClient {
  /** 调用模型并返回标准化响应；不得在 provider 内执行工具调用。 */
  generate(options: LlmGenerateOptions): Promise<LlmNormalizedResponse>;
}
