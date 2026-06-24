import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { agentMessageToLlmMessages } from "./context.js";
import { AgentRuntime } from "./runtime.js";
import type { LlmClient, LlmGenerateOptions, LlmNormalizedResponse } from "./llm.js";
import type { AgentMessage, MsgStore, MsgStoreScope } from "@shock-agent/memory";
import type { AgentTool } from "./tool.js";
import type { CompactRequest, CompactService } from "./compact.js";

const defaultScope: MsgStoreScope = {
  sessionId: "session-a",
  agentId: "agent-main",
};

class RecordingLlmClient implements LlmClient {
  readonly calls: LlmGenerateOptions[] = [];

  async generate(options: LlmGenerateOptions): Promise<LlmNormalizedResponse> {
    this.calls.push(options);

    return {
      role: "assistant",
      text: "主人收到",
      content: [{ type: "text", text: "主人收到" }],
      toolCalls: [],
      finishReason: "stop",
    };
  }
}

class RecordingMsgStore implements MsgStore<AgentMessage> {
  readonly sessions = new Map<string, AgentMessage[]>();
  readonly listedScopes: MsgStoreScope[] = [];
  readonly appendedScopes: MsgStoreScope[] = [];

  async listMessages(scope: MsgStoreScope): Promise<readonly AgentMessage[]> {
    this.listedScopes.push(scope);
    return [...(this.sessions.get(this.scopeKey(scope)) ?? [])];
  }

  async appendMessages(messages: readonly AgentMessage[], scope: MsgStoreScope): Promise<void> {
    this.appendedScopes.push(scope);
    const currentMessages = this.sessions.get(this.scopeKey(scope)) ?? [];
    currentMessages.push(...messages);
    this.sessions.set(this.scopeKey(scope), currentMessages);
  }

  async clear(scope: MsgStoreScope): Promise<void> {
    this.sessions.delete(this.scopeKey(scope));
  }

  private scopeKey(scope: MsgStoreScope): string {
    return `${scope.sessionId}:${scope.agentId}`;
  }
}

class ToolLoopLlmClient implements LlmClient {
  readonly calls: LlmGenerateOptions[] = [];

  constructor(private remainingToolTurns: number) {}

  async generate(options: LlmGenerateOptions): Promise<LlmNormalizedResponse> {
    this.calls.push(options);

    if (this.remainingToolTurns > 0) {
      this.remainingToolTurns -= 1;

      return {
        role: "assistant",
        text: "",
        content: [],
        toolCalls: [{ id: `tool-${this.calls.length}`, name: "noop", input: {} }],
        finishReason: "tool-calls",
      };
    }

    return {
      role: "assistant",
      text: "主人工具链完成",
      content: [{ type: "text", text: "主人工具链完成" }],
      toolCalls: [],
      finishReason: "stop",
    };
  }
}

class RecordingCompactService implements CompactService {
  readonly needCompactRequests: CompactRequest[] = [];
  readonly compactRequests: CompactRequest[] = [];

  constructor(private readonly shouldCompact: boolean) {}

  async needCompact(request: CompactRequest): Promise<boolean> {
    this.needCompactRequests.push(request);
    return this.shouldCompact;
  }

  async compact(request: CompactRequest) {
    this.compactRequests.push(request);

    return {
      messages: [
        {
          type: "message",
          role: "user",
          msg: { content: "压缩后消息" },
          timestamp: 2,
        },
      ],
      summary: {
        summary: "历史摘要",
      },
    };
  }
}

const noopTool: AgentTool = {
  name: "noop",
  label: "Noop",
  description: "测试用空工具。",
  parameters: {},
  async execute(toolCallId: string) {
    return {
      content: [{ type: "text", text: `ok:${toolCallId}` }],
      details: {},
    };
  },
};

describe("AgentRuntime", () => {
  it("uses scope to build context and persist messages", async () => {
    const llmClient = new RecordingLlmClient();
    const msgStore = new RecordingMsgStore();

    msgStore.sessions.set("session-a:agent-main", [
      {
        type: "message",
        role: "user",
        msg: { content: "历史消息" },
        timestamp: 1,
      },
    ]);

    const runtime = new AgentRuntime({
      scope: defaultScope,
      parentId: "parent-1",
      llmClient,
      msgStore,
      prompts: [{ name: "base", content: "你是 shock-agent。" }],
      skills: [{ name: "prefix", description: "前缀测试", content: "回复前加主人。" }],
    });

    const result = await runtime.run({ message: "当前消息" });

    assert.deepEqual(msgStore.listedScopes, [defaultScope]);
    assert.deepEqual(msgStore.appendedScopes, [defaultScope]);
    assert.equal(result.sessionId, "session-a");
    assert.equal(result.agentId, "agent-main");
    assert.deepEqual(result.finalMessage?.msg, {
      text: "主人收到",
      content: [{ type: "text", text: "主人收到" }],
      toolCalls: [],
      finishReason: "stop",
      usage: undefined,
      rawMessage: undefined,
    });
    assert.equal(msgStore.sessions.get("session-a:agent-main")?.at(-2)?.parent_id, "parent-1");
    assert.match(llmClient.calls[0]?.system ?? "", /你是 shock-agent/);
    assert.match(llmClient.calls[0]?.system ?? "", /prefix/);
    assert.deepEqual(
      llmClient.calls[0]?.messages.map((message) => message.role),
      ["user", "user"],
    );
  });

  it("updates prompts, skills and tools on the runtime instance", () => {
    const runtime = new AgentRuntime({
      scope: defaultScope,
      llmClient: new RecordingLlmClient(),
    });

    runtime.updatePrompts([{ name: "next", content: "新的 prompt" }]);
    runtime.updateSkillSet([{ name: "skill", description: "desc", content: "skill body" }]);
    runtime.updateToolSet([]);

    assert.equal(runtime.getPrompts()[0]?.name, "next");
    assert.equal(runtime.getSkillSet()[0]?.name, "skill");
    assert.deepEqual(runtime.getToolSet(), []);
  });

  it("continues tool loop until the model stops without a fixed turn limit", async () => {
    const llmClient = new ToolLoopLlmClient(9);
    const runtime = new AgentRuntime({
      scope: {
        sessionId: "session-tool-loop",
        agentId: "agent-main",
      },
      llmClient,
      tools: [noopTool],
    });

    const result = await runtime.run({ message: "连续调用工具" });

    assert.equal(llmClient.calls.length, 10);
    assert.equal(result.turns, 10);
    assert.equal(result.stopReason, "assistant_response");
    assert.deepEqual(result.finalMessage?.msg, {
      text: "主人工具链完成",
      content: [{ type: "text", text: "主人工具链完成" }],
      toolCalls: [],
      finishReason: "stop",
      usage: undefined,
      rawMessage: undefined,
    });
    assert.equal(result.messages.filter((message) => message.role === "tool").length, 9);
    assert.deepEqual(result.messages.find((message) => message.role === "tool")?.msg, {
      toolCallId: "tool-1",
      toolName: "noop",
      content: [{ type: "text", text: "ok:tool-1" }],
      details: {},
      isError: false,
      terminate: undefined,
    });
  });

  it("asks compact service whether compaction is needed before compacting context", async () => {
    const llmClient = new RecordingLlmClient();
    const skipCompactService = new RecordingCompactService(false);
    const runtime = new AgentRuntime({
      scope: {
        sessionId: "session-compact",
        agentId: "agent-main",
      },
      llmClient,
      compactService: skipCompactService,
    });

    await runtime.run({ message: "当前消息" });

    assert.equal(skipCompactService.needCompactRequests.length, 1);
    assert.equal(skipCompactService.compactRequests.length, 0);
    assert.deepEqual(
      llmClient.calls[0]?.messages.map((message) => message.content),
      ["当前消息"],
    );

    const compactingLlmClient = new RecordingLlmClient();
    const compactService = new RecordingCompactService(true);
    const compactingRuntime = new AgentRuntime({
      scope: {
        sessionId: "session-compact",
        agentId: "agent-main",
      },
      llmClient: compactingLlmClient,
      compactService,
    });

    await compactingRuntime.run({ message: "当前消息" });

    assert.equal(compactService.needCompactRequests.length, 1);
    assert.equal(compactService.compactRequests.length, 1);
    assert.deepEqual(
      compactingLlmClient.calls[0]?.messages.map((message) => message.content),
      ["历史摘要", "压缩后消息"],
    );
  });

  it("keeps previous LLM-visible prefix stable when compact is not used", async () => {
    const llmClient = new RecordingLlmClient();
    const msgStore = new RecordingMsgStore();
    const runtime = new AgentRuntime({
      scope: {
        sessionId: "session-prefix",
        agentId: "agent-main",
      },
      llmClient,
      msgStore,
    });

    const first = await runtime.run({ message: "第一轮" });
    const expectedPrefix = first.messages.flatMap(agentMessageToLlmMessages);

    await runtime.run({ message: "第二轮" });

    assert.deepEqual(llmClient.calls[1]?.messages.slice(0, expectedPrefix.length), expectedPrefix);
    assert.deepEqual(llmClient.calls[1]?.messages.at(-1), {
      role: "user",
      content: "第二轮",
      images: undefined,
    });
  });

  it("persists compact_summary as a structured message before assistant output", async () => {
    const llmClient = new RecordingLlmClient();
    const msgStore = new RecordingMsgStore();
    const runtime = new AgentRuntime({
      scope: {
        sessionId: "session-compact-persist",
        agentId: "agent-main",
      },
      llmClient,
      msgStore,
      compactService: new RecordingCompactService(true),
    });

    const result = await runtime.run({ message: "当前消息" });

    assert.equal(result.messages[1]?.type, "compact_summary");
    assert.equal(msgStore.sessions.get("session-compact-persist:agent-main")?.[1]?.type, "compact_summary");
  });
});
