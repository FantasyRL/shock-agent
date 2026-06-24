import type { LlmClient, LlmGenerateOptions } from "../llm.js";
import type { AgentMessage } from "@shock-agent/memory";

export interface SummarizeMessagesForCompactOptions {
  readonly llmClient: LlmClient;
  readonly summarySource: readonly AgentMessage[];
  readonly abortSignal?: AbortSignal;
}

export function buildSummaryPrompt(): string {
  return [
    "你是 shock-agent 的上下文压缩器。",
    "请总结历史上下文，供后续轮次继续工作。",
    "保留用户目标、关键约束、已完成结论、未完成事项、工具结果中的重要事实。",
    "不要编造信息，不要输出寒暄，不要重复最近消息原文。",
    "输出简洁中文段落，面向后续模型继续执行任务。",
  ].join("\n");
}

export async function summarizeMessagesForCompact(
  options: SummarizeMessagesForCompactOptions,
): Promise<string> {
  const response = await options.llmClient.generate(buildSummaryRequest(options));
  return response.text;
}

function buildSummaryRequest(options: SummarizeMessagesForCompactOptions): LlmGenerateOptions {
  return {
    system: buildSummaryPrompt(),
    abortSignal: options.abortSignal,
    messages: [
      {
        role: "user",
        content: renderMessagesForSummary(options.summarySource),
      },
    ],
  };
}

function renderMessagesForSummary(messages: readonly AgentMessage[]): string {
  return messages
    .map((message, index) => {
      return [
        `[#${index + 1}] type=${message.type} role=${message.role}`,
        renderPayload(message),
      ].join("\n");
    })
    .join("\n\n");
}

function renderPayload(message: AgentMessage): string {
  return JSON.stringify(message.msg, null, 2);
}
