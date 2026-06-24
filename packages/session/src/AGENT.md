# session src Guide

## 职责

- `model.ts` 定义 session scope、entry、meta 和 append 输入模型。
- `session_store.ts` 定义 `SessionStore` 接口。
- `in_memory_session_store.ts` 实现进程内 append-only entry、leaf 和 branch。
- `session_backed_msg_store.ts` 负责把 session branch 投影成 `MsgStore`。
- `index.ts` 只做公开 export。
- `index.test.ts` 覆盖 scope 隔离、leaf/branch 和 compact window 投影行为。

## 设计约束

- `src/` 只放公开 contract、进程内实现和最小测试，不放文件存储或外部服务集成。
- `index.ts` 不写业务逻辑，只聚合导出。
- 事件投影只认结构化消息类型，不引入额外业务状态机。
- 内存实现必须保留 append-only 历史；清空当前视图只移动 leaf。
- 适配层保持薄，不在这里扩展长期 memory、RAG、snapshot 或 extension 执行。
