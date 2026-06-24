import type { AgentMessage } from "@shock-agent/memory";
import type { SessionScope } from "@shock-agent/session";

export type AgentRuntimeScope = SessionScope;

export interface AgentRunInput {
  /** 当前用户输入；可以是纯文本，也可以是上层已构造好的 AgentMessage。 */
  readonly message: string | AgentMessage;

  /** 取消当前 run 的信号。 */
  readonly abortSignal?: AbortSignal;
}

export interface AgentRunResult {
  /** 本次 run 使用的 session id。 */
  readonly sessionId: string;

  /** 本次 run 使用的 agent id。 */
  readonly agentId: string;

  /** 本次 run 新产生并写入 store 的消息。 */
  readonly messages: readonly AgentMessage[];

  /** 本次 run 最后一条 assistant 消息。 */
  readonly finalMessage?: AgentMessage;

  /** loop 停止原因。 */
  readonly stopReason: AgentStopReason;

  /** 本次 run 实际完成的 assistant turn 数。 */
  readonly turns: number;
}

export interface PreparedContextMessages {
  /** 真正送给模型的上下文消息。 */
  readonly contextMessages: readonly AgentMessage[];

  /** 需要作为事件写回 store 的额外消息，例如 compact_summary。 */
  readonly persistedMessages: readonly AgentMessage[];
}

export type AgentStopReason =
  | "assistant_response"
  | "tool_terminated"
  | "aborted";

export interface AgentLoopState {
  /** 已从 store 读取的历史消息。 */
  readonly history: readonly AgentMessage[];

  /** 本次 run 内待发送或刚产生的消息。 */
  readonly pendingMessages: readonly AgentMessage[];

  /** 当前 turn 序号，从 0 开始。 */
  readonly turn: number;
}

export interface AgentStepResult {
  /** 本轮需要额外写回 store 的消息，例如 compact_summary。 */
  readonly persistedMessages: readonly AgentMessage[];

  /** 本轮 LLM 生成的 assistant 消息。 */
  readonly assistantMessage: AgentMessage;

  /** 本轮 tool call 执行后产生的 tool result 消息。 */
  readonly toolMessages: readonly AgentMessage[];

  /** 是否需要因为 tool call 继续下一轮 LLM 调用。 */
  readonly shouldContinue: boolean;

  /** 本轮明确给出的停止原因。 */
  readonly stopReason?: AgentStopReason;
}
