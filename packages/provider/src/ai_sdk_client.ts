import { generateText, type CoreMessage, type LanguageModel } from "ai";

import {
  findAiSdkAssistantMessage,
  normalizeAiSdkTextContent,
  normalizeAiSdkToolCalls,
  normalizeAiSdkUsage,
} from "./ai_sdk_normalize.js";
import { createUserMessage } from "./message.js";
import type { LlmClient, LlmGenerateOptions, LlmNormalizedResponse } from "./types.js";

// provider 负责模型调用和结果归一化，不执行 tool call。
export function createAiSdkLlmClient(model: LanguageModel): LlmClient {
  return {
    async generate(options: LlmGenerateOptions): Promise<LlmNormalizedResponse> {
      const result = await generateText({
        model,
        system: options.system,
        messages: options.messages.flatMap(toAiSdkMessage),
        abortSignal: options.abortSignal,
        maxOutputTokens: options.maxOutputTokens,
        temperature: options.temperature,
      });

      return {
        role: "assistant",
        text: result.text,
        content: normalizeAiSdkTextContent(result.text),
        toolCalls: normalizeAiSdkToolCalls(result.toolCalls),
        finishReason: result.finishReason ?? null,
        usage: normalizeAiSdkUsage(result.usage),
        rawMessage: findAiSdkAssistantMessage(result.response.messages),
      };
    },
  };
}

function toAiSdkMessage(message: LlmGenerateOptions["messages"][number]): readonly CoreMessage[] {
  if (message.role === "system") {
    return [{ role: "system", content: message.content }];
  }

  if (message.role === "user") {
    return [createUserMessage(message.content, message.images ?? [])];
  }

  if (message.role === "tool") {
    return [
      {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: message.toolCallId,
            toolName: message.toolName,
            output: {
              type: "text",
              value: message.content.map((item) => item.text).join("\n"),
            },
          },
        ],
      },
    ];
  }

  return [
    {
      role: "assistant",
      content: [
        ...message.content,
        ...(message.toolCalls ?? []).map((toolCall) => ({
          type: "tool-call" as const,
          toolCallId: toolCall.id,
          toolName: toolCall.name,
          input: toolCall.input,
        })),
      ],
    },
  ];
}
