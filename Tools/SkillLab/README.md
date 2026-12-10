# Timeline Skill Editor（技能实验室）

以 **Timeline 驱动** 的技能编辑器，读取 `Config/Skills/Skill_*.json`。

## 产品形态

**配置驱动 + 多轨道时间轴驱动**（不再保留技能逻辑节点画布）。

| 区域 | 职责 |
| --- | --- |
| 技能基础配置 | 目标选择、施放规则、冷却、消耗、打断（可折叠） |
| 多轨道 Timeline | 核心编辑区：Phase / Movement / State / Animation / VFX… |
| Clip 属性检查器 | 选中 Clip 后编辑时间与执行参数 |
| 运行调试 | 场景预览 · 事件日志 · 调试信息 |

固定配置管「技能怎么放」；时间轴管「何时执行」；条件触发预留在 Clip 检查器，不恢复节点图。

## 兼容性

- 不替换现有 Skill JSON Schema
- 轨道分组仅为视觉分类，映射到现有 Track 号
- 布局状态存 localStorage，与技能产出解耦

## 启动

```bash
cd Tools/SkillLab
npm install
npm run dev
```

`http://127.0.0.1:4192`
