export interface AgentPrompt {
  /** prompt 名称；存在时会作为 XML 属性进入 system prompt。 */
  readonly name?: string;

  /** prompt 正文。 */
  readonly content: string;
}

/** 将多个 prompt 按顺序格式化进 system prompt。 */
export function formatPromptsForSystem(prompts: readonly AgentPrompt[]): string {
  return prompts
    .map((prompt) => {
      if (!prompt.name) {
        return prompt.content;
      }

      return `<prompt name="${prompt.name}">\n${prompt.content}\n</prompt>`;
    })
    .filter((content) => content.length > 0)
    .join("\n\n");
}
