# compact

## 职责

- 承载 agent-core 内置默认 compact service 实现和纯函数辅助逻辑。
- 把轻量裁剪与 LLM 摘要拆成可独立测试的模块。

## 设计约束

- `service.ts` 负责 compact orchestration，`slim.ts` 和 `summarize.ts` 保持边界清晰。
- 所有阈值判断依赖外部 token 估算结果。
- 不引入消息存储、副作用型 runtime 逻辑。
- 不从 `@shock-agent/agent-core` 自引用；使用相对路径引用 core 内部 contract。
