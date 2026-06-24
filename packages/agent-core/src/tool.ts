import type {
  AgentTool as PiAgentTool,
  AgentToolUpdateCallback as PiAgentToolUpdateCallback,
  AgentToolResult as PiAgentToolResult,
} from "@earendil-works/pi-agent-core";

import type { LlmToolCall } from "./llm.js";
import type { AgentTextContent } from "@shock-agent/memory";

export type AgentTool = PiAgentTool;
export type ToolResult<TDetails = any> = PiAgentToolResult<TDetails>;
export type ToolUpdateCallback<TDetails = any> = PiAgentToolUpdateCallback<TDetails>;

export type AgentContent = ToolResult["content"][number];
export type ToolErrorDetails = {
  readonly code: string;
  readonly message: string;
};

export interface ToolContext {
  /** 当前执行目录 */
  readonly cwd: string;

  /** 工作区根目录；不传时默认等于 cwd */
  readonly workspaceRoot?: string;

  /** 工具执行超时时间，单位毫秒 */
  readonly timeoutMs?: number;
}

export interface ToolRuntimeOptions {
  /** 当前 runtime 暴露给模型的工具集合。 */
  readonly tools: readonly AgentTool[];

  /** 传给工具执行函数的取消信号。 */
  readonly abortSignal?: AbortSignal;
}

export interface ToolExecutionResult {
  /** 对应的 tool call id。 */
  readonly toolCallId: string;

  /** 执行的工具名。 */
  readonly toolName: string;

  /** 返回给模型的文本内容块。 */
  readonly content: readonly AgentTextContent[];

  /** 工具用于 UI、日志或 extension 的结构化详情。 */
  readonly details?: unknown;

  /** 是否以错误结果返回给模型。 */
  readonly isError: boolean;

  /** 工具是否要求当前 loop 在本批工具后停止。 */
  readonly terminate?: boolean;
}

/** 执行单个 tool call，并把 Pi 工具结果归一化为 core 的 ToolExecutionResult。 */
export async function executeToolCall(
  toolCall: LlmToolCall,
  options: ToolRuntimeOptions,
): Promise<ToolExecutionResult> {
  const tool = options.tools.find((candidate) => candidate.name === toolCall.name);

  if (!tool) {
    return {
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      content: [{ type: "text", text: `Tool not found: ${toolCall.name}` }],
      isError: true,
    };
  }

  try {
    const params = tool.prepareArguments ? tool.prepareArguments(toolCall.input) : toolCall.input;
    const result = await tool.execute(toolCall.id, params as never, options.abortSignal);

    return {
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      content: result.content
        .filter((item): item is Extract<typeof item, { type: "text" }> => item.type === "text")
        .map((item) => ({ type: "text", text: item.text })),
      details: result.details,
      isError: false,
      terminate: result.terminate,
    };
  } catch (error) {
    return {
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }],
      isError: true,
    };
  }
}
