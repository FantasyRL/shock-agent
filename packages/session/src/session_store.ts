import type { MemoryMessage } from "@shock-agent/memory";

import type {
  AppendSessionEntryInput,
  CreateSessionInput,
  SessionEntry,
  SessionMeta,
  SessionScope,
} from "./model.js";

export interface SessionStore<TMessage extends MemoryMessage = MemoryMessage> {
  createSession(input?: CreateSessionInput): Promise<SessionMeta>;
  getSession(sessionId: string): Promise<SessionMeta | undefined>;
  appendEntry(input: AppendSessionEntryInput<TMessage>): Promise<SessionEntry<TMessage>>;
  listEntries(sessionId: string): Promise<readonly SessionEntry<TMessage>[]>;
  getLeaf(scope: SessionScope): Promise<string | null>;
  setLeaf(scope: SessionScope, entryId: string | null): Promise<void>;
  getBranch(scope: SessionScope, leafId?: string | null): Promise<readonly SessionEntry<TMessage>[]>;
  branch(scope: SessionScope, fromEntryId: string | null): Promise<void>;
  appendMessages(messages: readonly TMessage[], scope: SessionScope): Promise<void>;
  clear(scope: SessionScope): Promise<void>;
}
