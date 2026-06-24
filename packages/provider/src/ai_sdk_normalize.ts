import type { CoreAssistantMessage, ModelMessage } from "ai";

import type { LlmTextBlock, LlmToolCall, LlmUsage } from "./types.js";

export interface AiSdkUsageLike {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly totalTokens?: number;
}

export interface AiSdkToolCallLike {
  readonly toolCallId: string;
  readonly toolName: string;
  readonly input: unknown;
  readonly providerExecuted?: boolean;
  readonly invalid?: boolean;
  readonly error?: unknown;
}

// 只抽取 agent-core 一期会消费的 usage 字段，避免把 SDK 原始结构向外扩散。
export function normalizeAiSdkUsage(usage: AiSdkUsageLike | undefined): LlmUsage | undefined {
  if (!usage) {
    return undefined;
  }

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  };
}

export function normalizeAiSdkTextContent(text: string): readonly LlmTextBlock[] {
  return text.length > 0 ? [{ type: "text", text }] : [];
}

export function normalizeAiSdkToolCalls(toolCalls: readonly AiSdkToolCallLike[]): readonly LlmToolCall[] {
  return toolCalls.map((toolCall) => ({
    id: toolCall.toolCallId,
    name: toolCall.toolName,
    input: toolCall.input,
    providerExecuted: toolCall.providerExecuted,
    invalid: toolCall.invalid,
    error: toolCall.error,
  }));
}

export function findAiSdkAssistantMessage(
  messages: readonly ModelMessage[],
): CoreAssistantMessage | undefined {
  return messages.find((message): message is CoreAssistantMessage => message.role === "assistant");
}
