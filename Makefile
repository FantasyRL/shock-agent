SHELL := /bin/bash

PNPM ?= pnpm
CLI_ARGS ?=

.DEFAULT_GOAL := help

.PHONY: help init install dev start typecheck build clean clean-all reinstall list-tools

help: ## 显示可用命令
	@awk 'BEGIN {FS = ":.*## "; printf "shock-agent Makefile\n\n"} /^[a-zA-Z0-9_-]+:.*## / {printf "  make %-12s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

init: install ## 初始化本地 pnpm workspace
	@echo "workspace initialized"

install: ## 安装 pnpm 依赖
	$(PNPM) install

dev: ## 启动本地开发入口；CLI 实现后接入 packages/cli
	@if [ -f packages/cli/package.json ]; then \
		$(PNPM) --filter @shock-agent/cli dev -- $(CLI_ARGS); \
	else \
		echo "packages/cli 尚未实现，当前可先运行 make typecheck 或 make build"; \
	fi

start: dev ## dev 的别名

typecheck: ## 运行 TypeScript 类型检查
	$(PNPM) typecheck

build: ## 构建 workspace
	$(PNPM) build

clean: ## 清理构建产物
	rm -rf packages/*/dist
	rm -f packages/*/*.tsbuildinfo

clean-all: clean ## 清理依赖和构建产物
	rm -rf node_modules packages/*/node_modules

reinstall: clean-all install ## 重新安装依赖

list-tools: ## 查看当前 builtin-tools 导出的工具名
	@$(PNPM) build >/dev/null
	@node --input-type=module -e "import { defaultToolSet } from './packages/builtin-tools/dist/index.js'; console.log(defaultToolSet.map((tool) => tool.name).join('\\n'));"
	@$(MAKE) clean >/dev/null
