@AGENTS.md

补充（只对 Claude Code 生效）：

- 这个仓库的「目标」是数据，不是提示词：先读 `ROADMAP.md`，再动手。
- 不要为了让测试通过而修改或删除既有测试；`no_test_weakening` 会拦。
- 提交前跑 `npm test && npm run roadmap:check`。
- 任何不在当前阶段（`status: active`）的想法，写进 `docs/backlog.md`，不要实现。
