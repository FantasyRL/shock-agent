# packages Guide

`packages/` 是 shock-agent 的 TypeScript monorepo package 集合。

## 职责

- 作为 npm workspace 的包容器。
- 每个一级子目录都是一个独立 package 边界。
- package 之间通过 package name 依赖，不通过跨目录相对路径偷用内部实现。
- 承载后续可独立构建、测试、发布或替换的模块。

## TypeScript Package 传统

在 TypeScript / Node 生态里，package 通常指 npm package，不是 Java package 那种纯命名空间。

一个 package 一般具备：

- `package.json`
- 独立 package name，例如 `@shock-agent/agent-core`
- 明确的 `exports`
- 自己的 `dependencies` / `devDependencies`
- 自己的构建产物，例如 `dist/`
- 可被 workspace 内其他 package 依赖

因此本项目中：

- `packages/agent-core/` 是核心运行时 package。
- `packages/cli/` 是 CLI package。
- `packages/builtin-tools/` 是内置工具 package。
- `packages/transports/`、`packages/permissions/`、`packages/mcp/`、`packages/extensions/`、`packages/memory/` 是后续演进 package。

## 包内分层

`common/model/service/infra` 是 package 内部的代码组织方式，不是 monorepo 根目录下的一级模块。

建议包内结构：

```text
packages/<name>/
  src/
    common/
    model/
    service/
    infra/
```

不是每个 package 都必须完整拥有这四层。只有职责需要时才创建。

## 依赖方向

一期建议依赖方向：

```text
@shock-agent/cli
  -> @shock-agent/agent-core
  -> @shock-agent/builtin-tools

@shock-agent/builtin-tools
  -> @shock-agent/agent-core
```

`cli` 负责把 `builtin-tools` 注册进 `agent-core`。`agent-core` 定义 tool contract 和 registry，不直接依赖具体内置工具实现。

后续 package 接入时，优先通过稳定 contract 接入 `agent-core`，不要让 `agent-core` 反向依赖 CLI、MCP、UI、具体 tool package 或具体 transport。

## 设计约束

- 根目录不放业务 `src/`。
- 根目录不创建业务级 `common/`、`model/`、`service/`、`infra/`。
- package 的公开能力通过 `exports` 暴露。
- package 内部实现默认不跨包直接引用。
- 跨包共享类型优先沉淀为明确 contract，而不是复制一份。
