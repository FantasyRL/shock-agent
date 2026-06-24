import type { MemoryMessage } from "@shock-agent/memory";

import type {
  AppendSessionEntryInput,
  CreateSessionInput,
  SessionEntry,
  SessionMeta,
  SessionScope,
} from "./model.js";
import type { SessionStore } from "./session_store.js";

/**
 * 进程内 SessionStore，只做接口联调和测试，不做文件落盘。
 */
export class InMemorySessionStore<TMessage extends MemoryMessage = MemoryMessage>
  implements SessionStore<TMessage>
{
  private readonly sessions = new Map<string, SessionMeta>();
  private readonly entries = new Map<string, SessionEntry<TMessage>[]>();
  private readonly entriesById = new Map<string, SessionEntry<TMessage>>();
  private readonly leafByScope = new Map<string, string | null>();

  private nextSequence = 1;

  async createSession(input: CreateSessionInput = {}): Promise<SessionMeta> {
    const sessionId = input.sessionId ?? this.createId("session");
    const existing = this.sessions.get(sessionId);

    if (existing) {
      return existing;
    }

    const now = Date.now();
    const meta: SessionMeta = {
      id: sessionId,
      createdAt: now,
      updatedAt: now,
    };

    this.sessions.set(sessionId, meta);
    this.entries.set(sessionId, []);
    return meta;
  }

  async getSession(sessionId: string): Promise<SessionMeta | undefined> {
    return this.sessions.get(sessionId);
  }

  async appendEntry(input: AppendSessionEntryInput<TMessage>): Promise<SessionEntry<TMessage>> {
    const session = await this.ensureSession(input.scope.sessionId);
    const entries = this.entries.get(session.id) ?? [];
    const parentId = input.parentId !== undefined
      ? input.parentId
      : await this.getLeaf(input.scope);
    const entry: SessionEntry<TMessage> = {
      id: this.createId("entry"),
      parentId,
      scope: input.scope,
      type: input.type ?? input.payload.type,
      sequence: this.nextSequence,
      timestamp: Date.now(),
      payload: input.payload,
    };

    this.nextSequence += 1;
    entries.push(entry);
    this.entries.set(session.id, entries);
    this.entriesById.set(entry.id, entry);
    this.leafByScope.set(this.scopeKey(input.scope), entry.id);
    this.touchSession(session.id);
    return entry;
  }

  async listEntries(sessionId: string): Promise<readonly SessionEntry<TMessage>[]> {
    return [...(this.entries.get(sessionId) ?? [])];
  }

  async getLeaf(scope: SessionScope): Promise<string | null> {
    return this.leafByScope.get(this.scopeKey(scope)) ?? null;
  }

  async setLeaf(scope: SessionScope, entryId: string | null): Promise<void> {
    if (entryId !== null) {
      const entry = this.entriesById.get(entryId);

      if (!entry || entry.scope.sessionId !== scope.sessionId || entry.scope.agentId !== scope.agentId) {
        throw new Error(`entry ${entryId} does not belong to scope ${this.scopeKey(scope)}`);
      }
    }

    await this.ensureSession(scope.sessionId);
    this.leafByScope.set(this.scopeKey(scope), entryId);
    this.touchSession(scope.sessionId);
  }

  async getBranch(
    scope: SessionScope,
    leafId?: string | null,
  ): Promise<readonly SessionEntry<TMessage>[]> {
    const resolvedLeafId = leafId === undefined ? await this.getLeaf(scope) : leafId;

    if (resolvedLeafId === null) {
      return [];
    }

    const branch: SessionEntry<TMessage>[] = [];
    let currentId: string | null = resolvedLeafId;

    while (currentId !== null) {
      const entry = this.entriesById.get(currentId);

      if (!entry) {
        break;
      }

      if (entry.scope.sessionId !== scope.sessionId || entry.scope.agentId !== scope.agentId) {
        break;
      }

      branch.push(entry);
      currentId = entry.parentId;
    }

    return branch.reverse();
  }

  async branch(scope: SessionScope, fromEntryId: string | null): Promise<void> {
    await this.setLeaf(scope, fromEntryId);
  }

  async appendMessages(messages: readonly TMessage[], scope: SessionScope): Promise<void> {
    for (const message of messages) {
      await this.appendEntry({
        scope,
        payload: message,
      });
    }
  }

  async clear(scope: SessionScope): Promise<void> {
    await this.branch(scope, null);
  }

  private async ensureSession(sessionId: string): Promise<SessionMeta> {
    return this.getSession(sessionId).then((session) => session ?? this.createSession({ sessionId }));
  }

  private touchSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return;
    }

    this.sessions.set(sessionId, {
      ...session,
      updatedAt: Date.now(),
    });
  }

  private createId(prefix: string): string {
    return `${prefix}-${this.nextSequence}`;
  }

  private scopeKey(scope: SessionScope): string {
    return `${scope.sessionId}:${scope.agentId}`;
  }
}
