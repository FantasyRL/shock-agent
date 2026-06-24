import { buildAgentContext } from "./context.js";
import type { LlmClient } from "./llm.js";
import {
  type AgentLoopState,
  type AgentRuntimeScope,
  type PreparedContextMessages,
  type AgentRunInput,
  type AgentRunResult,
  type AgentStepResult,
  type AgentStopReason,
} from "./model.js";
import {
  createAssistantAgentMessage,
  createToolResultAgentMessage,
  createUserAgentMessage,
} from "./message.js";
import type { AgentPrompt } from "./prompt.js";
import type { AgentSkill } from "./skills.js";
import type { AgentMessage, CompactSummaryMessagePayload, MsgStore } from "@shock-agent/memory";
import type { AgentTool } from "./tool.js";
import { executeToolCall } from "./tool.js";
import type { CompactService } from "./compact.js";

export interface AgentRuntimeOptions {
  /** 当前 runtime 所属 scope，用作 MsgStore 索引。 */
  readonly scope: AgentRuntimeScope;

  /** 派生子 agent 或分支 agent 的父级 id。 */
  readonly parentId?: string;

  /** LLM 调用接口 */
  readonly llmClient: LlmClient;

  /** 初始可用工具集合 */
  readonly tools?: readonly AgentTool[];

  /** 初始可用 skill 集合。 */
  readonly skills?: readonly AgentSkill[];

  /** 初始 prompt 集合。 */
  readonly prompts?: readonly AgentPrompt[];

  /** 消息存储；不传时 runtime 只返回本次 run 的内存结果。 */
  readonly msgStore?: MsgStore<AgentMessage>;

  /** compact 服务；是否触发和具体压缩策略都由外部实现。 */
  readonly compactService?: CompactService;
}

/**
 * 单个 agent 实例的最小运行时。
 *
 * AgentRuntime 持有一次会话需要的能力集合和外部依赖，只负责 loop 编排；
 * 不管理多个 session，也不实现 CLI、RPC、IPC 或事件订阅。
 */
export class AgentRuntime {
  /** 当前 runtime 的 scope，也是 MsgStore 的索引。 */
  readonly scope: AgentRuntimeScope;

  /** 当前 runtime 的 session id。 */
  readonly sessionId: string;

  /** 当前 runtime 的 agent id。 */
  readonly agentId: string;

  /** 派生子 agent 或分支 agent 的父级 id。 */
  readonly parentId?: string;

  private readonly llmClient: LlmClient;
  private readonly msgStore?: MsgStore<AgentMessage>;
  private readonly compactService?: CompactService;
  private tools: readonly AgentTool[];
  private skills: readonly AgentSkill[];
  private prompts: readonly AgentPrompt[];

  constructor(options: AgentRuntimeOptions) {
    this.scope = options.scope;
    this.sessionId = options.scope.sessionId;
    this.agentId = options.scope.agentId;
    this.parentId = options.parentId;
    this.llmClient = options.llmClient;
    this.msgStore = options.msgStore;
    this.compactService = options.compactService;
    this.tools = [...(options.tools ?? [])];
    this.skills = [...(options.skills ?? [])];
    this.prompts = [...(options.prompts ?? [])];
  }

  /** 替换当前 runtime 的工具集合；会复制顶层数组，避免外部继续修改。 */
  updateToolSet(tools: readonly AgentTool[]): void {
    this.tools = [...tools];
  }

  /** 替换当前 runtime 的 skill 集合；后续 step/run 会使用新集合。 */
  updateSkillSet(skills: readonly AgentSkill[]): void {
    this.skills = [...skills];
  }

  /** 替换当前 runtime 的 prompt 集合；后续 context builder 会使用新集合。 */
  updatePrompts(prompts: readonly AgentPrompt[]): void {
    this.prompts = [...prompts];
  }

  /** 返回当前工具集合副本。 */
  getToolSet(): readonly AgentTool[] {
    return [...this.tools];
  }

  /** 返回当前 skill 集合副本。 */
  getSkillSet(): readonly AgentSkill[] {
    return [...this.skills];
  }

  /** 返回当前 prompt 集合副本。 */
  getPrompts(): readonly AgentPrompt[] {
    return [...this.prompts];
  }

  /**
   * 执行完整 agent loop。
   *
   * 流程：读取 session 历史 -> 追加当前用户消息 -> 构造上下文 -> 调用 LLM ->
   * 执行 tool call -> tool result 转写为消息 -> 写回 MsgStore。
   */
  async run(input: AgentRunInput): Promise<AgentRunResult> {
    const history = await this.loadHistory();
    const currentMessage = createUserAgentMessage(input.message, this.parentId);
    const newMessages: AgentMessage[] = [currentMessage];
    let stopReason: AgentStopReason = "assistant_response";
    let turn = 0;

    while (true) {
      if (input.abortSignal?.aborted) {
        stopReason = "aborted";
        break;
      }

      const stepResult = await this.step(
        {
          history,
          pendingMessages: newMessages,
          turn,
        },
        input.abortSignal,
      );

      newMessages.push(...stepResult.persistedMessages, stepResult.assistantMessage, ...stepResult.toolMessages);

      if (!stepResult.shouldContinue) {
        stopReason = stepResult.stopReason ?? "assistant_response";
        break;
      }

      turn += 1;
    }

    await this.msgStore?.appendMessages(newMessages, this.scope);

    return {
      sessionId: this.sessionId,
      agentId: this.agentId,
      messages: newMessages,
      finalMessage: [...newMessages].reverse().find((message) => message.role === "assistant"),
      stopReason,
      turns: newMessages.filter((message) => message.role === "assistant").length,
    };
  }

  /** 执行单个 LLM turn
    * 1. 构造上下文：system prompt（包含 prompts、skills、tools 信息）+ 历史消息 + 本轮用户消息
    * 2. 调用 LLM 接口，获取 assistant 消息和 tool call 列表
    * 3. 依次执行 tool call，获取 tool result 消息列表
    * 4. 返回 assistant 消息、tool result 消息列表，当agent不需要调用tool时，返回终止标志
    */
  async step(state: AgentLoopState, abortSignal?: AbortSignal): Promise<AgentStepResult> {
    const preparedContext = await this.prepareContextMessages(
      [...state.history, ...state.pendingMessages],
      abortSignal,
    );
    const contextMessages = preparedContext.contextMessages;
    const currentMessages = contextMessages.slice(state.history.length);
    const history = contextMessages.slice(0, state.history.length);
    const context = buildAgentContext({
      prompts: this.prompts,
      skills: this.skills,
      tools: this.tools,
      history,
      currentMessages,
    });

    const response = await this.llmClient.generate({
      system: context.system,
      messages: context.messages,
      tools: this.tools,
      abortSignal,
    });
    const assistantMessage = createAssistantAgentMessage(response, this.parentId);
    const toolMessages: AgentMessage[] = [];

    for (const toolCall of response.toolCalls) {
      const toolResult = await executeToolCall(toolCall, {
        tools: this.tools,
        abortSignal,
      });
      toolMessages.push(createToolResultAgentMessage(toolResult, this.parentId));

      if (toolResult.terminate) {
        return {
          persistedMessages: preparedContext.persistedMessages,
          assistantMessage,
          toolMessages,
          shouldContinue: false,
          stopReason: "tool_terminated",
        };
      }
    }

    return {
      persistedMessages: preparedContext.persistedMessages,
      assistantMessage,
      toolMessages,
      shouldContinue: response.toolCalls.length > 0,
    };
  }

  /** 从 store 读取当前 session 的历史消息。 */
  private async loadHistory(): Promise<readonly AgentMessage[]> {
    return this.msgStore?.listMessages(this.scope) ?? [];
  }

  /** 先询问外部 compact service 是否需要压缩，再按返回结果改写上下文。 */
  private async prepareContextMessages(
    messages: readonly AgentMessage[],
    abortSignal?: AbortSignal,
  ): Promise<PreparedContextMessages> {
    if (!this.compactService) {
      return {
        contextMessages: messages,
        persistedMessages: [],
      };
    }

    const request = {
      sessionId: this.sessionId,
      messages,
      abortSignal,
    };

    if (!(await this.compactService.needCompact(request))) {
      return {
        contextMessages: messages,
        persistedMessages: [],
      };
    }

    const compacted = await this.compactService.compact(request);

    if (!compacted.summary) {
      return {
        contextMessages: compacted.messages,
        persistedMessages: [],
      };
    }

    const summaryPayload: CompactSummaryMessagePayload = {
      summary: compacted.summary.summary,
      tokensBefore: compacted.summary.tokensBefore,
      tokensAfter: compacted.summary.tokensAfter,
      details: compacted.summary.details,
    };

    const summaryMessage: AgentMessage = {
      type: "compact_summary",
      role: "system",
      msg: summaryPayload,
      parent_id: this.parentId,
      timestamp: Date.now(),
    };

    return {
      contextMessages: [summaryMessage, ...compacted.messages],
      persistedMessages: [summaryMessage],
    };
  }
}
