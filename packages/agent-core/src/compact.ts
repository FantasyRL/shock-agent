import type { AgentMessage, CompactionSummary } from "@shock-agent/memory";

export type { CompactionSummary } from "@shock-agent/memory";

export interface CompactOptions {
  /** compact 发生阈值；上下文预算使用率达到该比例时，needCompact 可以返回 true，例如 0.9。 */
  readonly triggerThresholdRatio: number;

  /** 总结阈值；轻量 compact 后如果仍高于该比例，具体实现可再通过 LLM 总结上下文，例如 0.8。 */
  readonly summarizeThresholdRatio: number;
}

export interface CompactRequest {
  /** 当前 session id。 */
  readonly sessionId: string;

  /** 待 compact 的上下文消息。 */
  readonly messages: readonly AgentMessage[];

  /** 上层取消信号。 */
  readonly abortSignal?: AbortSignal;
}

export interface CompactResult {
  /** compact 后保留给下一轮 LLM 的消息。 */
  readonly messages: readonly AgentMessage[];

  /** 可选压缩摘要；存在时 runtime 会转成 compact_summary 消息。 */
  readonly summary?: CompactionSummary;
}

export interface CompactService {
  /** compact 策略配置；由具体 service 使用，runtime 不读取。 */
  readonly options?: CompactOptions;

  /** 判断当前上下文是否需要 compact；阈值、预算和估算逻辑都属于具体 service。 */
  needCompact(request: CompactRequest): Promise<boolean> | boolean;

  /** 执行具体 compact；实现放在 service 或上层组合包。 */
  compact(request: CompactRequest): Promise<CompactResult>;
}
