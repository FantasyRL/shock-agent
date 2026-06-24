export interface AgentSkill {
  /** skill 稳定名称，用于模型识别和后续显式调用。 */
  readonly name: string;

  /** skill 的模型可见描述。 */
  readonly description: string;

  /** skill 完整指令内容；如果只想暴露描述，可以留空。 */
  readonly content?: string;

  /** skill 文件路径，用于模型定位和后续加载相对资源。 */
  readonly filePath?: string;

  /** 为 true 时不进入模型可见 skill 列表。 */
  readonly disableModelInvocation?: boolean;
}

/** 将可被模型调用的 skills 格式化为 system prompt 片段。 */
export function formatSkillsForSystem(skills: readonly AgentSkill[]): string {
  const visibleSkills = skills.filter((skill) => !skill.disableModelInvocation);

  if (visibleSkills.length === 0) {
    return "";
  }

  return [
    "<skills>",
    ...visibleSkills.map((skill) => {
      const body = skill.content ?? "";
      const location = skill.filePath ? `\n<file>${skill.filePath}</file>` : "";

      return [
        `<skill name="${skill.name}">`,
        `<description>${skill.description}</description>`,
        location,
        body.length > 0 ? `<content>\n${body}\n</content>` : "",
        "</skill>",
      ]
        .filter((part) => part.length > 0)
        .join("\n");
    }),
    "</skills>",
  ].join("\n");
}
