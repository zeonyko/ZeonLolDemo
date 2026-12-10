import type { SkillConfigFile } from '../types/skill'

// src/data → repo root Config/Skills (four levels up)
const skillModules = import.meta.glob<SkillConfigFile>(
  '../../../../Config/Skills/Skill_*.json',
  { eager: true, import: 'default' },
)

export interface SkillListItem {
  id: number
  name: string
  group: string
  fileName: string
  file: SkillConfigFile
}

function groupForSkillId(id: number): string {
  if (id >= 40000000) return '防御塔'
  if (id >= 30000000) return '野怪'
  if (id >= 20000000) return '小兵'
  if (id >= 11000000) return '英雄技能'
  if (id >= 10000000) return '召唤 / 远程'
  return '其他'
}

export function loadSkillCatalog(): SkillListItem[] {
  const items: SkillListItem[] = []
  for (const [path, file] of Object.entries(skillModules)) {
    if (!file?.Logic) continue
    const fileName = path.split('/').pop() ?? path
    items.push({
      id: file.Logic.SkillId,
      name: file.Logic.Name || `Skill ${file.Logic.SkillId}`,
      group: groupForSkillId(file.Logic.SkillId),
      fileName,
      file,
    })
  }
  return items.sort((a, b) => a.id - b.id)
}

export function groupSkills(items: SkillListItem[]): Map<string, SkillListItem[]> {
  const map = new Map<string, SkillListItem[]>()
  for (const item of items) {
    const list = map.get(item.group) ?? []
    list.push(item)
    map.set(item.group, list)
  }
  return map
}
