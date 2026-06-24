import type { MemoryMessage, MsgStore, MsgStoreScope } from "@shock-agent/memory";

import type { SessionStore } from "./session_store.js";

/**
 * 把 SessionStore 投影成 MsgStore，让 agent-core 继续只依赖消息存储接口。
 */
export class SessionBackedMsgStore<TMessage extends MemoryMessage = MemoryMessage>
  implements MsgStore<TMessage>
{
  constructor(private readonly sessionStore: SessionStore<TMessage>) {}

  async listMessages(scope: MsgStoreScope): Promise<readonly TMessage[]> {
    const entries = await this.sessionStore.getBranch(scope);
    const messages = entries.map((entry) => entry.payload);
    const summaryIndex = findLastCompactSummaryIndex(messages);

    return summaryIndex >= 0 ? messages.slice(summaryIndex) : messages;
  }

  async appendMessages(messages: readonly TMessage[], scope: MsgStoreScope): Promise<void> {
    await this.sessionStore.appendMessages(messages, scope);
  }

  async clear(scope: MsgStoreScope): Promise<void> {
    await this.sessionStore.clear(scope);
  }
}

function findLastCompactSummaryIndex(messages: readonly MemoryMessage[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.type === "compact_summary") {
      return index;
    }
  }

  return -1;
}
