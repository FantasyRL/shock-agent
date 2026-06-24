import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { InMemoryMsgStore, type AgentMessage, type MsgStoreScope } from "./index.js";

const scopeA: MsgStoreScope = {
  sessionId: "session-1",
  agentId: "agent-a",
};

const scopeB: MsgStoreScope = {
  sessionId: "session-1",
  agentId: "agent-b",
};

function createMessage(content: string): AgentMessage {
  return {
    type: "message",
    role: "user",
    msg: { content },
    timestamp: 1,
  };
}

describe("InMemoryMsgStore", () => {
  it("isolates messages by sessionId and agentId", async () => {
    const store = new InMemoryMsgStore<AgentMessage>();

    await store.appendMessages([createMessage("a-1"), createMessage("a-2")], scopeA);
    await store.appendMessages([createMessage("b-1")], scopeB);

    assert.deepEqual(
      (await store.listMessages(scopeA)).map((message) => (message.msg as { content: string }).content),
      ["a-1", "a-2"],
    );
    assert.deepEqual(
      (await store.listMessages(scopeB)).map((message) => (message.msg as { content: string }).content),
      ["b-1"],
    );
  });

  it("returns copies so callers cannot mutate internal state", async () => {
    const store = new InMemoryMsgStore<AgentMessage>();

    await store.appendMessages([createMessage("safe-copy")], scopeA);
    const listed = await store.listMessages(scopeA);

    assert.equal(listed.length, 1);
    (listed as AgentMessage[]).push(createMessage("mutated"));

    assert.equal((await store.listMessages(scopeA)).length, 1);
  });
});
