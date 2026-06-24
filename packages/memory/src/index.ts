import type { MemoryMessage } from "./message.js";

export type {
  AgentImageContent,
  AgentMessage,
  AgentMessagePayload,
  AgentMessageRole,
  AgentMessageType,
  AgentTextContent,
  AgentToolCall,
  AgentUsage,
  AssistantMessagePayload,
  CompactSummaryMessagePayload,
  CompactionSummary,
  MemoryMessage,
  MemoryMessageRole,
  MemoryMessageType,
  ToolResultMessagePayload,
  UserMessagePayload,
} from "./message.js";

export interface MsgStoreScope {
  /** 会话 id，用于隔离同一 session 的消息空间。 */
  readonly sessionId: string;

  /** agent 分支 id，用于隔离同一 session 下不同 agent 的消息分支。 */
  readonly agentId: string;
}

export interface MsgStore<TMessage extends MemoryMessage = MemoryMessage> {
  listMessages(scope: MsgStoreScope): Promise<readonly TMessage[]>;
  appendMessages(messages: readonly TMessage[], scope: MsgStoreScope): Promise<void>;
  clear(scope: MsgStoreScope): Promise<void>;
}

/**
 * 一期只提供进程内消息存储，按 scope 隔离不同 session/agent 的消息分支。
 */
export class InMemoryMsgStore<TMessage extends MemoryMessage = MemoryMessage>
  implements MsgStore<TMessage>
{
  private readonly sessions = new Map<string, Map<string, TMessage[]>>();

  async listMessages(scope: MsgStoreScope): Promise<readonly TMessage[]> {
    const messages = this.sessions.get(scope.sessionId)?.get(scope.agentId) ?? [];
    // 返回副本，避免调用方绕过 MsgStore 直接修改内部状态。
    return [...messages];
  }

  async appendMessages(messages: readonly TMessage[], scope: MsgStoreScope): Promise<void> {
    if (messages.length === 0) {
      return;
    }

    const scopedSessions = this.getOrCreateScopedSessions(scope.sessionId);
    const currentMessages = scopedSessions.get(scope.agentId) ?? [];
    currentMessages.push(...messages);
    scopedSessions.set(scope.agentId, currentMessages);
  }

  async clear(scope: MsgStoreScope): Promise<void> {
    const scopedSessions = this.sessions.get(scope.sessionId);

    if (!scopedSessions) {
      return;
    }

    scopedSessions.delete(scope.agentId);

    if (scopedSessions.size === 0) {
      this.sessions.delete(scope.sessionId);
    }
  }

  private getOrCreateScopedSessions(sessionId: string): Map<string, TMessage[]> {
    const scopedSessions = this.sessions.get(sessionId);

    if (scopedSessions) {
      return scopedSessions;
    }

    const nextScopedSessions = new Map<string, TMessage[]>();
    this.sessions.set(sessionId, nextScopedSessions);
    return nextScopedSessions;
  }
}
