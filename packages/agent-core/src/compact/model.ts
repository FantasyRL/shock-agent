import type { CompactOptions } from "../compact.js";
import type { LlmClient } from "../llm.js";
import type { AgentMessage } from "@shock-agent/memory";

export interface TokenEstimateRequest {
  readonly messages: readonly AgentMessage[];
}

export interface TokenEstimateResult {
  readonly tokens: number;
  readonly maxContextTokens: number;
}

export interface TokenEstimator {
  estimate(request: TokenEstimateRequest): Promise<TokenEstimateResult> | TokenEstimateResult;
}

export interface DefaultCompactServiceOptions extends CompactOptions {
  readonly llmClient: LlmClient;
  readonly tokenEstimator: TokenEstimator;
  readonly recentMessageCount?: number;
  readonly maxToolResultTextChars?: number;
}

export interface ResolvedCompactServiceOptions extends CompactOptions {
  readonly llmClient: LlmClient;
  readonly tokenEstimator: TokenEstimator;
  readonly recentMessageCount: number;
  readonly maxToolResultTextChars: number;
}
