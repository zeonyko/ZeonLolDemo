# 技能实验室（Skill Lab）

网页版时间轴技能编辑器，读取仓库根目录 `Config/Skills/Skill_*.json`。

## 功能

- **技能库文件夹**：仅用于展示分类（localStorage），**不写入**技能 JSON 产出
- **施法链路总览**：右侧看板展示 Windup → Hit → … 步骤链
- **时间轴**：Logic 默认；Ctrl+滚轮缩放、Alt/中键平移、拖边缘改时长、吸附、Clip 列表点选
- **运行沙盘**：多单位（敌/友/中立）、Buff 标签、命中飘字；可拖拽单位，Shift+点击切换阵营
- **事件记录** / **导出 JSON** / 技能头详细字段

## 启动

```bash
cd Tools/SkillLab
npm install
npm run dev
```

默认：`http://127.0.0.1:4192`

## 说明

- 权威配置仍是 `Config/Skills/`；导出文件需自行放回后再跑同步脚本
- 预览为前端示意，不连接权威战斗服
- 文件夹树与技能导出解耦，换浏览器/清缓存会回到默认分类种子
