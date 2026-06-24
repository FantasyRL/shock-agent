import type {
  AgentImageContent,
  AgentMessage,
  AssistantMessagePayload,
  ToolResultMessagePayload,
  UserMessagePayload,
} from "@shock-agent/memory";
import type { LlmMessage } from "./llm.js";
import type { AgentPrompt } from "./prompt.js";
import { formatPromptsForSystem } from "./prompt.js";
import type { AgentSkill } from "./skills.js";
import { formatSkillsForSystem } from "./skills.js";
import type { AgentTool } from "./tool.js";

export interface BuildContextOptions {
  /** 当前 runtime 生效的 prompt 列表。 */
  readonly prompts: readonly AgentPrompt[];

  /** 当前 runtime 生效的 skill 列表。 */
  readonly skills: readonly AgentSkill[];

  /** 当前 runtime 生效的工具列表。 */
  readonly tools: readonly AgentTool[];

  /** session 历史消息。 */
  readonly history: readonly AgentMessage[];

  /** 本次 run 新增或待发送消息。 */
  readonly currentMessages: readonly AgentMessage[];
}

export interface BuiltAgentContext {
  /** 拼接后的 system prompt。 */
  readonly system: string;

  /** 转换后的 LLM 消息上下文。 */
  readonly messages: readonly LlmMessage[];
}

/** 构造一次 LLM 调用需要的 system prompt 和 messages。 */
export function buildAgentContext(options: BuildContextOptions): BuiltAgentContext {
  return {
    system: buildSystemPrompt(options.prompts, options.skills, options.tools),
    messages: [...options.history, ...options.currentMessages].flatMap(agentMessageToLlmMessages),
  };
}

/** 按 prompt、skill、tool 的顺序拼接 system prompt。 */
export function buildSystemPrompt(
  prompts: readonly AgentPrompt[],
  skills: readonly AgentSkill[],
  tools: readonly AgentTool[],
): string {
  const sections = [
    formatPromptsForSystem(prompts),
    formatSkillsForSystem(skills),
    formatToolsForSystem(tools),
  ].filter((section) => section.length > 0);

  return sections.join("\n\n");
}

/** 将 core 内部 AgentMessage 映射为 provider 边界的 LlmMessage。 */
export function agentMessageToLlmMessages(message: AgentMessage): readonly LlmMessage[] {
  if (message.type === "compact_summary" && message.role === "system") {
    const payload = normalizeCompactSummaryPayload(message.msg);

    return payload.summary.length > 0 ? [{ role: "system", content: payload.summary }] : [];
  }

  if (message.role === "assistant") {
    const payload = normalizeAssistantPayload(message.msg);

    return [
      {
        role: "assistant",
        text: payload.text,
        content: payload.content,
        toolCalls: payload.toolCalls,
        finishReason: payload.finishReason,
        usage: payload.usage,
      },
    ];
  }

  if (message.role === "tool" || message.type === "tool_result") {
    const payload = normalizeToolResultPayload(message.msg);

    return [
      {
        role: "tool",
        content: payload.content,
        toolCallId: payload.toolCallId,
        toolName: payload.toolName,
        isError: payload.isError,
      },
    ];
  }

  const payload = normalizeUserPayload(message.msg);

  if (payload.content.length === 0 && (payload.images?.length ?? 0) === 0) {
    return [];
  }

  return [
    {
      role: "user",
      content: payload.content,
      images: payload.images?.map((image) => normalizeImagePart(image)),
    },
  ];
}

/** 生成模型可见的工具列表描述；真实 schema 仍通过 LlmGenerateOptions.tools 透传。 */
function formatToolsForSystem(tools: readonly AgentTool[]): string {
  if (tools.length === 0) {
    return "";
  }

  return [
    "<tools>",
    ...tools.map((tool) => `<tool name="${tool.name}">\n${tool.description}\n</tool>`),
    "</tools>",
  ].join("\n");
}

function normalizeUserPayload(payload: AgentMessage["msg"]): UserMessagePayload {
  if (typeof payload === "string") {
    return { content: payload };
  }

  if (isRecord(payload) && typeof payload.content === "string") {
    return {
      content: payload.content,
      images: normalizeImageArray(payload.images),
    };
  }

  return {
    content: stringifyUnknown(payload),
  };
}

function normalizeAssistantPayload(payload: AgentMessage["msg"]): AssistantMessagePayload {
  if (isRecord(payload)) {
    const content = Array.isArray(payload.content)
      ? payload.content.flatMap((item) =>
          isRecord(item) && item.type === "text" && typeof item.text === "string"
            ? [{ type: "text" as const, text: item.text }]
            : [],
        )
      : [];
    const toolCalls = Array.isArray(payload.toolCalls)
      ? payload.toolCalls.flatMap((toolCall) =>
          isRecord(toolCall) &&
          typeof toolCall.id === "string" &&
          typeof toolCall.name === "string"
            ? [
                {
                  id: toolCall.id,
                  name: toolCall.name,
                  input: toolCall.input,
                  providerExecuted:
                    typeof toolCall.providerExecuted === "boolean" ? toolCall.providerExecuted : undefined,
                  invalid: typeof toolCall.invalid === "boolean" ? toolCall.invalid : undefined,
                  error: toolCall.error,
                },
              ]
            : [],
        )
      : [];

    const text =
      typeof payload.text === "string"
        ? payload.text
        : content.map((item) => item.text).join("\n");

    return {
      text,
      content,
      toolCalls,
      finishReason: typeof payload.finishReason === "string" || payload.finishReason === null
        ? payload.finishReason
        : null,
      usage: isRecord(payload.usage)
        ? {
            inputTokens: typeof payload.usage.inputTokens === "number" ? payload.usage.inputTokens : undefined,
            outputTokens: typeof payload.usage.outputTokens === "number" ? payload.usage.outputTokens : undefined,
            totalTokens: typeof payload.usage.totalTokens === "number" ? payload.usage.totalTokens : undefined,
          }
        : undefined,
      rawMessage: payload.rawMessage,
    };
  }

  const text = stringifyUnknown(payload);
  return {
    text,
    content: text.length > 0 ? [{ type: "text", text }] : [],
    toolCalls: [],
    finishReason: null,
  };
}

function normalizeToolResultPayload(payload: AgentMessage["msg"]): ToolResultMessagePayload {
  if (isRecord(payload) && typeof payload.toolCallId === "string" && typeof payload.toolName === "string") {
    return {
      toolCallId: payload.toolCallId,
      toolName: payload.toolName,
      content: Array.isArray(payload.content)
        ? payload.content.flatMap((item) =>
            isRecord(item) && item.type === "text" && typeof item.text === "string"
              ? [{ type: "text" as const, text: item.text }]
              : [],
          )
        : [],
      details: payload.details,
      isError: typeof payload.isError === "boolean" ? payload.isError : false,
      terminate: typeof payload.terminate === "boolean" ? payload.terminate : undefined,
    };
  }

  return {
    toolCallId: "",
    toolName: "",
    content: [],
    isError: false,
  };
}

function normalizeCompactSummaryPayload(payload: AgentMessage["msg"]): { summary: string } {
  if (isRecord(payload) && typeof payload.summary === "string") {
    return { summary: payload.summary };
  }

  return { summary: stringifyUnknown(payload) };
}

function normalizeImageArray(images: unknown): readonly AgentImageContent[] | undefined {
  if (!Array.isArray(images)) {
    return undefined;
  }

  const normalized = images.flatMap((image) =>
    isRecord(image) && image.type === "image" && (typeof image.data === "string" || image.data instanceof URL)
      ? [
          {
            type: "image" as const,
            data: image.data,
            mediaType: typeof image.mediaType === "string" ? image.mediaType : undefined,
          },
        ]
      : [],
  );

  return normalized.length > 0 ? normalized : undefined;
}

function normalizeImagePart(image: AgentImageContent) {
  return {
    data: image.data,
    mediaType: image.mediaType,
  };
}

function stringifyUnknown(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  if (content === null || content === undefined) {
    return "";
  }

  if (typeof content === "number" || typeof content === "boolean" || typeof content === "bigint") {
    return String(content);
  }

  try {
    return JSON.stringify(content);
  } catch {
    return String(content);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
