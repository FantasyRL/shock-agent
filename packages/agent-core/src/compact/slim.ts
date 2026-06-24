import type { AgentMessage, AssistantMessagePayload, ToolResultMessagePayload } from "@shock-agent/memory";

export interface SlimCompactMessagesOptions {
  readonly maxToolResultTextChars?: number;
}

export function slimCompactMessages(
  messages: readonly AgentMessage[],
  options: SlimCompactMessagesOptions = {},
): readonly AgentMessage[] {
  const maxToolResultTextChars = options.maxToolResultTextChars ?? 4000;
  const compacted: AgentMessage[] = [];

  for (const message of messages) {
    if (shouldDropEmptyAssistantMessage(message)) {
      continue;
    }

    const normalized = slimToolResultMessage(message, maxToolResultTextChars);

    if (
      normalized.type === "compact_summary" &&
      compacted.at(-1)?.type === "compact_summary"
    ) {
      compacted[compacted.length - 1] = normalized;
      continue;
    }

    compacted.push(normalized);
  }

  return compacted;
}

function shouldDropEmptyAssistantMessage(message: AgentMessage): boolean {
  if (message.role !== "assistant" || message.type !== "message") {
    return false;
  }

  const payload = message.msg as AssistantMessagePayload;
  return payload.text === "" && payload.content.length === 0 && payload.toolCalls.length === 0;
}

function slimToolResultMessage(message: AgentMessage, maxToolResultTextChars: number): AgentMessage {
  if (message.type !== "tool_result" || message.role !== "tool") {
    return message;
  }

  const payload = message.msg as ToolResultMessagePayload;
  return {
    ...message,
    msg: {
      ...payload,
      content: trimTextBlocks(payload.content, maxToolResultTextChars),
    },
  };
}

function trimTextBlocks(
  content: ToolResultMessagePayload["content"],
  maxToolResultTextChars: number,
): ToolResultMessagePayload["content"] {
  if (maxToolResultTextChars < 0) {
    return content;
  }

  let remaining = maxToolResultTextChars;

  return content.map((block) => {
    if (remaining <= 0) {
      return { ...block, text: "" };
    }

    if (block.text.length <= remaining) {
      remaining -= block.text.length;
      return block;
    }

    const trimmed = block.text.slice(0, remaining);
    remaining = 0;
    return { ...block, text: trimmed };
  });
}
