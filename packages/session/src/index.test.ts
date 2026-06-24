import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import type { AgentMessage, MsgStoreScope } from "@shock-agent/memory";

import { InMemorySessionStore, JsonlSessionStore, SessionBackedMsgStore } from "./index.js";

const scope: MsgStoreScope = {
  sessionId: "session-1",
  agentId: "agent-a",
};

function createMessage(type: AgentMessage["type"], content: string): AgentMessage {
  return {
    type,
    role: type === "compact_summary" ? "system" : "user",
    msg: type === "compact_summary" ? { summary: content } : { content },
    timestamp: 1,
  };
}

describe("SessionBackedMsgStore", () => {
  it("returns only the latest branch window from the last compact_summary", async () => {
    const sessionStore = new InMemorySessionStore<AgentMessage>();
    const store = new SessionBackedMsgStore(sessionStore);

    await store.appendMessages(
      [
        createMessage("message", "old-1"),
        createMessage("compact_summary", "summary-1"),
        createMessage("message", "recent-1"),
        createMessage("compact_summary", "summary-2"),
        createMessage("message", "recent-2"),
      ],
      scope,
    );

    const listed = await store.listMessages(scope);

    assert.deepEqual(
      listed.map((message) =>
        message.type === "compact_summary"
          ? (message.msg as { summary: string }).summary
          : (message.msg as { content: string }).content,
      ),
      ["summary-2", "recent-2"],
    );
  });

  it("isolates branches by scope", async () => {
    const sessionStore = new InMemorySessionStore<AgentMessage>();
    const store = new SessionBackedMsgStore(sessionStore);

    await store.appendMessages([createMessage("message", "branch-a")], scope);
    await store.appendMessages(
      [createMessage("message", "branch-b")],
      { sessionId: "session-1", agentId: "agent-b" },
    );

    assert.equal((await store.listMessages(scope)).length, 1);
    assert.equal((await store.listMessages({ sessionId: "session-1", agentId: "agent-b" })).length, 1);
  });

  it("moves leaf when branching and appends the next message on a new path", async () => {
    const sessionStore = new InMemorySessionStore<AgentMessage>();
    const store = new SessionBackedMsgStore(sessionStore);

    const first = await sessionStore.appendEntry({
      scope,
      payload: createMessage("message", "first"),
    });
    await sessionStore.appendEntry({
      scope,
      payload: createMessage("message", "second"),
    });

    await sessionStore.branch(scope, first.id);
    await store.appendMessages([createMessage("message", "branched")], scope);

    assert.deepEqual(
      (await store.listMessages(scope)).map((message) => (message.msg as { content: string }).content),
      ["first", "branched"],
    );
    assert.equal((await sessionStore.listEntries(scope.sessionId)).length, 3);
  });

  it("clear only resets the current leaf and keeps historical entries", async () => {
    const sessionStore = new InMemorySessionStore<AgentMessage>();
    const store = new SessionBackedMsgStore(sessionStore);

    await store.appendMessages([createMessage("message", "kept-history")], scope);
    await store.clear(scope);

    assert.deepEqual(await store.listMessages(scope), []);
    assert.equal((await sessionStore.listEntries(scope.sessionId)).length, 1);
  });

  it("persists entries and scope leaf through JsonlSessionStore reloads", async () => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), "shock-session-"));

    try {
      const sessionStore = new JsonlSessionStore<AgentMessage>({ rootDir });
      const store = new SessionBackedMsgStore(sessionStore);

      await store.appendMessages(
        [createMessage("message", "first"), createMessage("message", "second")],
        scope,
      );

      const reloadedSessionStore = new JsonlSessionStore<AgentMessage>({ rootDir });
      const reloadedStore = new SessionBackedMsgStore(reloadedSessionStore);

      assert.deepEqual(
        (await reloadedStore.listMessages(scope)).map((message) => (message.msg as { content: string }).content),
        ["first", "second"],
      );
      assert.equal((await reloadedSessionStore.getSession(scope.sessionId))?.id, scope.sessionId);
      assert.equal((await reloadedSessionStore.listEntries(scope.sessionId)).length, 2);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it("persists branches and compact projection through JsonlSessionStore reloads", async () => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), "shock-session-"));

    try {
      const sessionStore = new JsonlSessionStore<AgentMessage>({ rootDir });
      const store = new SessionBackedMsgStore(sessionStore);

      const first = await sessionStore.appendEntry({
        scope,
        payload: createMessage("message", "first"),
      });
      await store.appendMessages(
        [
          createMessage("message", "discarded"),
          createMessage("compact_summary", "summary"),
          createMessage("message", "kept"),
        ],
        scope,
      );
      await sessionStore.branch(scope, first.id);
      await store.appendMessages([createMessage("message", "branched")], scope);

      const reloadedSessionStore = new JsonlSessionStore<AgentMessage>({ rootDir });
      const reloadedStore = new SessionBackedMsgStore(reloadedSessionStore);

      assert.deepEqual(
        (await reloadedStore.listMessages(scope)).map((message) => (message.msg as { content: string }).content),
        ["first", "branched"],
      );
      assert.equal((await reloadedSessionStore.listEntries(scope.sessionId)).length, 5);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });
});
