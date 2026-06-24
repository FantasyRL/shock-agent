import type { MemoryMessage } from "@shock-agent/memory";

export type { MemoryMessage, MsgStore, MsgStoreScope } from "@shock-agent/memory";

/** 默认主 agent id；上层未派生子 agent 时使用该消息流。 */
export const DEFAULT_AGENT_ID = "main";

export interface SessionScope {
  /** 会话 id，用于定位同一任务链路。 */
  readonly sessionId: string;

  /** 当前 agent 分支 id。 */
  readonly agentId: string;

  /** 派生子 agent 时记录父 agent。 */
  readonly parentAgentId?: string;

  /** 派生、回退或分支时记录父 entry。 */
  readonly parentEntryId?: string | null;
}

export type SessionEntryType =
  | "message"
  | "tool_result"
  | "compact_summary"
  | "branch"
  | "extension"
  | (string & {});

export interface SessionMeta {
  /** 会话 id。 */
  readonly id: string;

  /** 会话创建时间，毫秒时间戳。 */
  readonly createdAt: number;

  /** 最近更新时间，毫秒时间戳。 */
  readonly updatedAt: number;
}

export interface CreateSessionInput {
  /** 可选 session id；不传时由 store 生成。 */
  readonly sessionId?: string;
}

export interface SessionEntry<TMessage extends MemoryMessage = MemoryMessage> {
  /** 当前 entry id，在 SessionStore 内全局唯一。 */
  readonly id: string;

  /** 父 entry id；为 null 表示当前 branch 根节点。 */
  readonly parentId: string | null;

  /** 事件所属 scope。 */
  readonly scope: SessionScope;

  /** entry 类型，默认来自 message.type。 */
  readonly type: SessionEntryType;

  /** 事件顺序号，仅在当前 store 内单调递增。 */
  readonly sequence: number;

  /** 事件产生时间，毫秒时间戳。 */
  readonly timestamp: number;

  /** 当前事件承载的结构化 payload。 */
  readonly payload: TMessage;
}

export interface AppendSessionEntryInput<TMessage extends MemoryMessage = MemoryMessage> {
  /** entry 所属 scope。 */
  readonly scope: SessionScope;

  /** entry payload。 */
  readonly payload: TMessage;

  /** 可显式指定父 entry；不传时挂到当前 scope leaf 后。 */
  readonly parentId?: string | null;

  /** 可显式指定 entry 类型；不传时使用 payload.type。 */
  readonly type?: SessionEntryType;
}
