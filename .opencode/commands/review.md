---
description: 审查当前改动（后台子会话，只读）
agent: reviewer
subagent: true
---

审查当前工作区相对 HEAD 的改动，只关注正确性、回归风险和测试缺口。

```diff
!`git diff HEAD`
```

如果 diff 为空，改为审查最近一次提交：

```diff
!`git show --stat --patch HEAD`
```

按严重程度输出发现，并给出是否建议合并的结论。
