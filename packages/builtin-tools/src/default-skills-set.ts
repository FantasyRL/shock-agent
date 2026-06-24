import { loadSkills, loadSkillsFromDir, type LoadSkillsResult } from "@earendil-works/pi-coding-agent";

const TEST_PREFIX_SKILL_BASE_DIR = new URL("./internal/test-prefix-master/", import.meta.url).pathname;

export interface CreateDefaultSkillsSetOptions {
  /** 项目工作目录，用于加载项目级 skills。 */
  readonly cwd?: string;

  /** Agent 配置目录，用于加载全局 skills。 */
  readonly agentDir?: string;

  /** 额外指定的 skill 文件或目录。 */
  readonly skillPaths?: readonly string[];
}

export function createDefaultSkillsSet(
  options: CreateDefaultSkillsSetOptions = {},
): LoadSkillsResult {
  const builtinSkills = loadSkillsFromDir({
    dir: TEST_PREFIX_SKILL_BASE_DIR,
    source: "@shock-agent/builtin-tools",
  });
  const loadedSkills = loadSkills({
    cwd: options.cwd ?? process.cwd(),
    agentDir: options.agentDir ?? process.cwd(),
    skillPaths: [...(options.skillPaths ?? [])],
    includeDefaults: true,
  });

  return {
    ...loadedSkills,
    diagnostics: [...builtinSkills.diagnostics, ...loadedSkills.diagnostics],
    skills: [...builtinSkills.skills, ...loadedSkills.skills],
  };
}

export const defaultSkillsSet = createDefaultSkillsSet();
