import { createCodingTools } from "@earendil-works/pi-coding-agent";
import type { AgentTool } from "@earendil-works/pi-agent-core";

export function createDefaultToolSet(cwd = process.cwd()): AgentTool<any, any>[] {
  return createCodingTools(cwd);
}

export const defaultToolSet: AgentTool<any, any>[] = createDefaultToolSet();
