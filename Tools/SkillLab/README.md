# Timeline Skill Editor（技能实验室）

以 **Timeline 驱动** 的技能编辑器，读取 `Config/Skills/Skill_*.json`。

## 产品形态

**配置驱动 + 多轨道时间轴驱动**（不再保留技能逻辑节点画布）。

| 区域 | 职责 |
| --- | --- |
| 多轨道 Timeline | 核心编辑区：Phase / Movement / State / Animation / VFX… |
| 右侧属性检查器 | **技能配置** ↔ **Clip 属性** 自由切换；选中 Clip 时自动切到 Clip 页 |
| 运行调试 | 场景预览 · 事件日志 · 调试信息 |

固定配置与 Clip 参数共用右侧面板；时间轴管「何时执行」；条件触发预留在 Clip 页，不恢复节点图。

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
