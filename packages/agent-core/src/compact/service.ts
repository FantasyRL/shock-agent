import type { CompactRequest, CompactResult, CompactService } from "../compact.js";
import type { AgentMessage } from "@shock-agent/memory";

import type { DefaultCompactServiceOptions, ResolvedCompactServiceOptions, TokenEstimateResult } from "./model.js";
import { slimCompactMessages } from "./slim.js";
import { summarizeMessagesForCompact } from "./summarize.js";

const DEFAULT_RECENT_MESSAGE_COUNT = 12;
const DEFAULT_MAX_TOOL_RESULT_TEXT_CHARS = 4000;

export function createDefaultCompactService(options: DefaultCompactServiceOptions): CompactService {
  const resolved = resolveOptions(options);

  return {
    options: {
      triggerThresholdRatio: resolved.triggerThresholdRatio,
      summarizeThresholdRatio: resolved.summarizeThresholdRatio,
    },
    async needCompact(request: CompactRequest): Promise<boolean> {
      const estimate = await resolved.tokenEstimator.estimate({ messages: request.messages });
      return ratioOf(estimate) >= resolved.triggerThresholdRatio;
    },
    async compact(request: CompactRequest): Promise<CompactResult> {
      const tokensBefore = await resolved.tokenEstimator.estimate({ messages: request.messages });
      const slimMessages = slimCompactMessages(request.messages, {
        maxToolResultTextChars: resolved.maxToolResultTextChars,
      });
      const slimEstimate = await resolved.tokenEstimator.estimate({ messages: slimMessages });

      if (ratioOf(slimEstimate) < resolved.summarizeThresholdRatio) {
        return { messages: slimMessages };
      }

      const recentMessages = slimMessages.slice(-resolved.recentMessageCount);
      const summarySource = slimMessages.slice(0, Math.max(0, slimMessages.length - recentMessages.length));

      if (summarySource.length === 0) {
        return { messages: recentMessages };
      }

      const summaryText = await summarizeMessagesForCompact({
        llmClient: resolved.llmClient,
        summarySource,
        abortSignal: request.abortSignal,
      });
      const tokensAfter = await resolved.tokenEstimator.estimate({
        messages: [createSummaryMessage(summaryText), ...recentMessages],
      });

      return {
        messages: recentMessages,
        summary: {
          summary: summaryText,
          tokensBefore: tokensBefore.tokens,
          tokensAfter: tokensAfter.tokens,
          details: {
            slimTokens: slimEstimate.tokens,
            maxContextTokens: slimEstimate.maxContextTokens,
            summarySourceCount: summarySource.length,
            recentMessageCount: recentMessages.length,
          },
        },
      };
    },
  };
}

function resolveOptions(options: DefaultCompactServiceOptions): ResolvedCompactServiceOptions {
  if (!options.llmClient) {
    throw new Error("createDefaultCompactService requires llmClient");
  }

  if (!options.tokenEstimator) {
    throw new Error("createDefaultCompactService requires tokenEstimator");
  }

  return {
    ...options,
    recentMessageCount: options.recentMessageCount ?? DEFAULT_RECENT_MESSAGE_COUNT,
    maxToolResultTextChars: options.maxToolResultTextChars ?? DEFAULT_MAX_TOOL_RESULT_TEXT_CHARS,
  };
}

function ratioOf(estimate: TokenEstimateResult): number {
  if (estimate.maxContextTokens <= 0) {
    throw new Error("tokenEstimator must return maxContextTokens greater than 0");
  }

  return estimate.tokens / estimate.maxContextTokens;
}

function createSummaryMessage(summary: string): AgentMessage {
  return {
    type: "compact_summary",
    role: "system",
    msg: { summary },
  };
}
