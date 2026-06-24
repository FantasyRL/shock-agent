import type {
  AgentMessage,
  AssistantMessagePayload,
  ToolResultMessagePayload,
  UserMessagePayload,
} from "@shock-agent/memory";

import type { LlmNormalizedResponse } from "./llm.js";
import type { ToolExecutionResult } from "./tool.js";

/** 把外部输入统一转换成 user AgentMessage，并在需要时补 parent_id。 */
export function createUserAgentMessage(message: string | AgentMessage, parentId?: string): AgentMessage {
  if (typeof message !== "string") {
    return parentId && message.parent_id === undefined ? { ...message, parent_id: parentId } : message;
  }

  const payload: UserMessagePayload = {
    content: message,
  };

  return {
    type: "message",
    role: "user",
    msg: payload,
    parent_id: parentId,
    timestamp: Date.now(),
  };
}

/** 把 provider 标准化响应转成结构化 assistant 消息。 */
export function createAssistantAgentMessage(
  response: LlmNormalizedResponse,
  parentId?: string,
): AgentMessage {
  const payload: AssistantMessagePayload = {
    text: response.text,
    content: response.content,
    toolCalls: response.toolCalls,
    finishReason: response.finishReason,
    usage: response.usage,
    rawMessage: response.rawMessage,
  };

  return {
    type: "message",
    role: "assistant",
    msg: payload,
    parent_id: parentId,
    timestamp: Date.now(),
  };
}

/** 把工具执行结果转写成可落库、可继续喂给模型的 AgentMessage。 */
export function createToolResultAgentMessage(result: ToolExecutionResult, parentId?: string): AgentMessage {
  const payload: ToolResultMessagePayload = {
    toolCallId: result.toolCallId,
    toolName: result.toolName,
    content: result.content,
    details: result.details,
    isError: result.isError,
    terminate: result.terminate,
  };

  return {
    type: "tool_result",
    role: "tool",
    msg: payload,
    parent_id: parentId,
    timestamp: Date.now(),
  };
}
