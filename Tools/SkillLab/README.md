# 技能实验室（Skill Lab）

网页版时间轴技能编辑器，读取仓库根目录 `Config/Skills/Skill_*.json`，用于浏览、微调与预览技能配置。

## 功能

- **技能库**：按分组浏览全部技能，支持搜索
- **时间轴**：Logic / Presentation 多轨 Clip，可拖动时间、点选编辑
- **运行预览**：2D 俯视示意射程、位移与命中形状
- **事件记录**：随播放头推进的 Clip 事件日志
- **导出 JSON**：下载当前编辑结果（格式与现有配置兼容）

## 启动

```bash
cd Tools/SkillLab
npm install
npm run dev
```

默认地址：`http://127.0.0.1:4192`

## 构建

```bash
npm run build
```

## 说明

- 权威配置仍是仓库 `Config/Skills/`；本工具通过 Vite 直接打包这些 JSON。
- 导出文件需自行放回 `Config/Skills/` 后再跑 `Tools/sync_config-同步配置表.bat` 同步到客户端/服务器。
- 当前预览为前端示意，不连接权威战斗服。
