import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CompactRequest, CompactService } from "../compact.js";
import type { LlmClient, LlmGenerateOptions, LlmNormalizedResponse } from "../llm.js";
import type { AgentMessage } from "@shock-agent/memory";

import {
  createDefaultCompactService,
  slimCompactMessages,
  type TokenEstimateRequest,
  type TokenEstimateResult,
  type TokenEstimator,
} from "./index.js";

class RecordingLlmClient implements LlmClient {
  readonly calls: LlmGenerateOptions[] = [];

  constructor(private readonly responseText = "历史摘要") {}

  async generate(options: LlmGenerateOptions): Promise<LlmNormalizedResponse> {
    this.calls.push(options);

    return {
      role: "assistant",
      text: this.responseText,
      content: [{ type: "text", text: this.responseText }],
      toolCalls: [],
      finishReason: "stop",
    };
  }
}

class QueueTokenEstimator implements TokenEstimator {
  readonly calls: TokenEstimateRequest[] = [];

  constructor(private readonly queue: TokenEstimateResult[]) {}

  estimate(request: TokenEstimateRequest): TokenEstimateResult {
    this.calls.push(request);
    const next = this.queue.shift();

    if (!next) {
      throw new Error("missing token estimate");
    }

    return next;
  }
}

function createMessage(
  overrides: Partial<AgentMessage> & Pick<AgentMessage, "type" | "role" | "msg">,
): AgentMessage {
  return {
    timestamp: 1,
    ...overrides,
  };
}

function createRequest(messages: readonly AgentMessage[]): CompactRequest {
  return {
    sessionId: "session-1",
    messages,
  };
}

describe("agent-core compact", () => {
  it("returns false when needCompact stays below trigger threshold", async () => {
    const service = createDefaultCompactService({
      llmClient: new RecordingLlmClient(),
      tokenEstimator: new QueueTokenEstimator([{ tokens: 89, maxContextTokens: 100 }]),
      triggerThresholdRatio: 0.9,
      summarizeThresholdRatio: 0.8,
    });

    const result = await service.needCompact(
      createRequest([createMessage({ type: "message", role: "user", msg: { content: "hello" } })]),
    );

    assert.equal(result, false);
  });

  it("returns true when needCompact reaches trigger threshold", async () => {
    const service = createDefaultCompactService({
      llmClient: new RecordingLlmClient(),
      tokenEstimator: new QueueTokenEstimator([{ tokens: 90, maxContextTokens: 100 }]),
      triggerThresholdRatio: 0.9,
      summarizeThresholdRatio: 0.8,
    });

    const result = await service.needCompact(
      createRequest([createMessage({ type: "message", role: "user", msg: { content: "hello" } })]),
    );

    assert.equal(result, true);
  });

  it("throws when llmClient is missing", () => {
    assert.throws(
      () =>
        createDefaultCompactService({
          llmClient: undefined as unknown as LlmClient,
          tokenEstimator: new QueueTokenEstimator([{ tokens: 1, maxContextTokens: 100 }]),
          triggerThresholdRatio: 0.9,
          summarizeThresholdRatio: 0.8,
        }),
      /llmClient/,
    );
  });

  it("throws when tokenEstimator is missing", () => {
    assert.throws(
      () =>
        createDefaultCompactService({
          llmClient: new RecordingLlmClient(),
          tokenEstimator: undefined as unknown as TokenEstimator,
          triggerThresholdRatio: 0.9,
          summarizeThresholdRatio: 0.8,
        }),
      /tokenEstimator/,
    );
  });

  it("slims before summarize and skips llm when slimmed context falls below summarize threshold", async () => {
    const llmClient = new RecordingLlmClient();
    const estimator = new QueueTokenEstimator([
      { tokens: 95, maxContextTokens: 100 },
      { tokens: 60, maxContextTokens: 100 },
    ]);
    const service = createDefaultCompactService({
      llmClient,
      tokenEstimator: estimator,
      triggerThresholdRatio: 0.9,
      summarizeThresholdRatio: 0.8,
      maxToolResultTextChars: 5,
    });
    const requestMessages = [
      createMessage({
        type: "message",
        role: "assistant",
        msg: {
          text: "",
          content: [],
          toolCalls: [],
          finishReason: "stop",
        },
      }),
      createMessage({
        type: "tool_result",
        role: "tool",
        msg: {
          toolCallId: "tool-1",
          toolName: "search",
          content: [{ type: "text", text: "1234567890" }],
          details: { rows: 1 },
          isError: false,
          terminate: true,
        },
      }),
    ] satisfies readonly AgentMessage[];

    const result = await service.compact(createRequest(requestMessages));

    assert.equal(llmClient.calls.length, 0);
    assert.equal(estimator.calls.length, 2);
    assert.deepEqual(result.summary, undefined);
    assert.deepEqual(result.messages, slimCompactMessages(requestMessages, { maxToolResultTextChars: 5 }));
  });

  it("calls llm and returns summary plus recent messages when slimmed context still exceeds summarize threshold", async () => {
    const llmClient = new RecordingLlmClient("保留用户目标和工具结论");
    const estimator = new QueueTokenEstimator([
      { tokens: 95, maxContextTokens: 100 },
      { tokens: 88, maxContextTokens: 100 },
      { tokens: 30, maxContextTokens: 100 },
    ]);
    const service = createDefaultCompactService({
      llmClient,
      tokenEstimator: estimator,
      triggerThresholdRatio: 0.9,
      summarizeThresholdRatio: 0.8,
      recentMessageCount: 2,
    });
    const requestMessages = [
      createMessage({ type: "compact_summary", role: "system", msg: { summary: "旧摘要-1" } }),
      createMessage({ type: "compact_summary", role: "system", msg: { summary: "旧摘要-2" } }),
      createMessage({ type: "message", role: "user", msg: { content: "用户目标" } }),
      createMessage({
        type: "tool_result",
        role: "tool",
        msg: {
          toolCallId: "tool-1",
          toolName: "search",
          content: [{ type: "text", text: "工具结果" }],
          details: { source: "db" },
          isError: false,
        },
      }),
      createMessage({
        type: "message",
        role: "assistant",
        msg: {
          text: "最近回复",
          content: [{ type: "text", text: "最近回复" }],
          toolCalls: [],
          finishReason: "stop",
        },
      }),
    ] satisfies readonly AgentMessage[];

    const result = await service.compact(createRequest(requestMessages));

    assert.equal(llmClient.calls.length, 1);
    assert.deepEqual(
      result.messages,
      slimCompactMessages(requestMessages).slice(-2),
    );
    assert.equal(result.summary?.summary, "保留用户目标和工具结论");
    assert.equal(result.summary?.tokensBefore, 95);
    assert.equal(result.summary?.tokensAfter, 30);
    assert.deepEqual(result.summary?.details, {
      slimTokens: 88,
      maxContextTokens: 100,
      summarySourceCount: 2,
      recentMessageCount: 2,
    });
    assert.match(llmClient.calls[0]?.system ?? "", /总结历史上下文/);
    const firstPromptMessage = llmClient.calls[0]?.messages[0];
    assert.equal(firstPromptMessage?.role, "user");
    assert.match((firstPromptMessage as { content: string }).content, /旧摘要-2/);
    assert.match((firstPromptMessage as { content: string }).content, /用户目标/);
  });

  it("does not require or operate on MsgStore", async () => {
    const service: CompactService = createDefaultCompactService({
      llmClient: new RecordingLlmClient(),
      tokenEstimator: new QueueTokenEstimator([
        { tokens: 30, maxContextTokens: 100 },
        { tokens: 20, maxContextTokens: 100 },
      ]),
      triggerThresholdRatio: 0.9,
      summarizeThresholdRatio: 0.8,
    });

    const result = await service.compact(
      createRequest([createMessage({ type: "message", role: "user", msg: { content: "only-memory-free" } })]),
    );

    assert.deepEqual(result, {
      messages: [createMessage({ type: "message", role: "user", msg: { content: "only-memory-free" } })],
    });
  });
});
