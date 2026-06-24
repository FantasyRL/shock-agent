import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile, appendFile } from "node:fs/promises";
import path from "node:path";

import type { MemoryMessage } from "@shock-agent/memory";

import type {
  AppendSessionEntryInput,
  CreateSessionInput,
  SessionEntry,
  SessionMeta,
  SessionScope,
} from "./model.js";
import type { SessionStore } from "./session_store.js";

export interface JsonlSessionStoreOptions {
  /** Directory that contains `<session-id>.jsonl` and `<session-id>.meta.json` files. */
  readonly rootDir: string;
}

interface PersistedSessionState {
  readonly version: 1;
  readonly session: SessionMeta;
  readonly leaves: Record<string, string | null>;
  readonly nextSequence: number;
}

/**
 * JSONL-backed SessionStore.
 *
 * Entries are append-only in `<session-id>.jsonl`; session metadata and scope
 * leaves are kept in `<session-id>.meta.json` so branch state survives restart.
 */
export class JsonlSessionStore<TMessage extends MemoryMessage = MemoryMessage>
  implements SessionStore<TMessage>
{
  private readonly rootDir: string;
  private readonly sessions = new Map<string, SessionMeta>();
  private readonly entries = new Map<string, SessionEntry<TMessage>[]>();
  private readonly entriesById = new Map<string, SessionEntry<TMessage>>();
  private readonly loadedEntries = new Set<string>();
  private readonly leafByScope = new Map<string, string | null>();

  private initialized = false;
  private nextSequence = 1;

  constructor(options: JsonlSessionStoreOptions) {
    this.rootDir = options.rootDir;
  }

  async createSession(input: CreateSessionInput = {}): Promise<SessionMeta> {
    await this.ensureInitialized();

    const sessionId = input.sessionId ?? `session-${randomUUID()}`;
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
    this.loadedEntries.add(sessionId);
    await this.persistSessionState(sessionId);
    return meta;
  }

  async getSession(sessionId: string): Promise<SessionMeta | undefined> {
    await this.ensureInitialized();
    return this.sessions.get(sessionId);
  }

  async appendEntry(input: AppendSessionEntryInput<TMessage>): Promise<SessionEntry<TMessage>> {
    await this.ensureInitialized();

    const session = await this.ensureSession(input.scope.sessionId);
    await this.loadEntries(session.id);

    const entries = this.entries.get(session.id) ?? [];
    const parentId = input.parentId !== undefined
      ? input.parentId
      : await this.getLeaf(input.scope);
    const entry: SessionEntry<TMessage> = {
      id: this.createEntryId(),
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
    await appendFile(this.sessionFile(session.id), `${JSON.stringify(entry)}\n`, "utf8");
    await this.touchSession(session.id);
    return entry;
  }

  async listEntries(sessionId: string): Promise<readonly SessionEntry<TMessage>[]> {
    await this.ensureInitialized();
    await this.loadEntries(sessionId);
    return [...(this.entries.get(sessionId) ?? [])];
  }

  async getLeaf(scope: SessionScope): Promise<string | null> {
    await this.ensureInitialized();
    return this.leafByScope.get(this.scopeKey(scope)) ?? null;
  }

  async setLeaf(scope: SessionScope, entryId: string | null): Promise<void> {
    await this.ensureInitialized();

    if (entryId !== null) {
      await this.loadEntries(scope.sessionId);
      const entry = this.entriesById.get(entryId);

      if (!entry || entry.scope.sessionId !== scope.sessionId || entry.scope.agentId !== scope.agentId) {
        throw new Error(`entry ${entryId} does not belong to scope ${this.scopeKey(scope)}`);
      }
    }

    await this.ensureSession(scope.sessionId);
    this.leafByScope.set(this.scopeKey(scope), entryId);
    await this.touchSession(scope.sessionId);
  }

  async getBranch(
    scope: SessionScope,
    leafId?: string | null,
  ): Promise<readonly SessionEntry<TMessage>[]> {
    await this.ensureInitialized();
    await this.loadEntries(scope.sessionId);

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

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await mkdir(this.rootDir, { recursive: true });

    const files = await readdir(this.rootDir);

    for (const file of files) {
      if (!file.endsWith(".meta.json")) {
        continue;
      }

      const state = await this.readSessionState(path.join(this.rootDir, file));
      this.sessions.set(state.session.id, state.session);
      this.nextSequence = Math.max(this.nextSequence, state.nextSequence);

      for (const [scopeKey, leafId] of Object.entries(state.leaves)) {
        this.leafByScope.set(scopeKey, leafId);
      }
    }

    this.initialized = true;
  }

  private async ensureSession(sessionId: string): Promise<SessionMeta> {
    const session = this.sessions.get(sessionId);

    if (session) {
      return session;
    }

    return this.createSession({ sessionId });
  }

  private async loadEntries(sessionId: string): Promise<void> {
    if (this.loadedEntries.has(sessionId)) {
      return;
    }

    let raw = "";

    try {
      raw = await readFile(this.sessionFile(sessionId), "utf8");
    } catch (error) {
      if (isNotFoundError(error)) {
        this.entries.set(sessionId, []);
        this.loadedEntries.add(sessionId);
        return;
      }

      throw error;
    }

    const entries: SessionEntry<TMessage>[] = [];
    const lines = raw.split("\n");

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]?.trim();

      if (!line) {
        continue;
      }

      try {
        const entry = JSON.parse(line) as SessionEntry<TMessage>;
        entries.push(entry);
        this.entriesById.set(entry.id, entry);
        this.nextSequence = Math.max(this.nextSequence, entry.sequence + 1);
      } catch (error) {
        throw new Error(
          `failed to parse session ${sessionId} JSONL line ${index + 1}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    this.entries.set(sessionId, entries);
    this.loadedEntries.add(sessionId);
  }

  private async touchSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return;
    }

    this.sessions.set(sessionId, {
      ...session,
      updatedAt: Date.now(),
    });
    await this.persistSessionState(sessionId);
  }

  private async persistSessionState(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return;
    }

    const state: PersistedSessionState = {
      version: 1,
      session,
      leaves: this.leavesForSession(sessionId),
      nextSequence: this.nextSequence,
    };
    const filePath = this.metaFile(sessionId);
    const tempPath = `${filePath}.${randomUUID()}.tmp`;

    await mkdir(this.rootDir, { recursive: true });
    await writeFile(tempPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
    await rename(tempPath, filePath);
  }

  private async readSessionState(filePath: string): Promise<PersistedSessionState> {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedSessionState>;

    if (parsed.version !== 1 || !parsed.session || typeof parsed.session.id !== "string") {
      throw new Error(`invalid session metadata file: ${filePath}`);
    }

    return {
      version: 1,
      session: parsed.session,
      leaves: parsed.leaves ?? {},
      nextSequence: typeof parsed.nextSequence === "number" ? parsed.nextSequence : 1,
    };
  }

  private leavesForSession(sessionId: string): Record<string, string | null> {
    const leaves: Record<string, string | null> = {};

    for (const [scopeKey, leafId] of this.leafByScope.entries()) {
      if (scopeKey.startsWith(`${sessionId}:`)) {
        leaves[scopeKey] = leafId;
      }
    }

    return leaves;
  }

  private createEntryId(): string {
    return `entry-${this.nextSequence}`;
  }

  private sessionFile(sessionId: string): string {
    return path.join(this.rootDir, `${sessionId}.jsonl`);
  }

  private metaFile(sessionId: string): string {
    return path.join(this.rootDir, `${sessionId}.meta.json`);
  }

  private scopeKey(scope: SessionScope): string {
    return `${scope.sessionId}:${scope.agentId}`;
  }
}

function isNotFoundError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
