import type { SkillListItem } from './catalog'

/** 仅用于技能库展示分类，不进入技能 JSON 产出 */
export interface LabFolder {
  id: string
  name: string
  parentId: string | null
}

export interface LabLibraryState {
  folders: LabFolder[]
  /** skillId -> folderId；未出现则视为未分类 */
  placement: Record<string, string>
}

const STORAGE_KEY = 'skill-lab.library-folders.v1'

function defaultState(items: SkillListItem[]): LabLibraryState {
  const folders: LabFolder[] = [
    { id: 'hero', name: '英雄技能', parentId: null },
    { id: 'summoner', name: '召唤 / 远程', parentId: null },
    { id: 'minion', name: '小兵', parentId: null },
    { id: 'jungle', name: '野怪', parentId: null },
    { id: 'tower', name: '防御塔', parentId: null },
  ]
  const placement: Record<string, string> = {}
  for (const item of items) {
    const id = item.id
    if (id >= 40000000) placement[String(id)] = 'tower'
    else if (id >= 30000000) placement[String(id)] = 'jungle'
    else if (id >= 20000000) placement[String(id)] = 'minion'
    else if (id >= 11000000) placement[String(id)] = 'hero'
    else if (id >= 10000000) placement[String(id)] = 'summoner'
  }
  return { folders, placement }
}

export function loadLibraryState(items: SkillListItem[]): LabLibraryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState(items)
    const parsed = JSON.parse(raw) as LabLibraryState
    if (!parsed?.folders?.length) return defaultState(items)
    // 新技能若无归类，按默认规则补上
    const seeded = defaultState(items)
    for (const item of items) {
      const key = String(item.id)
      if (parsed.placement[key] == null && seeded.placement[key]) {
        parsed.placement[key] = seeded.placement[key]
      }
    }
    return parsed
  } catch {
    return defaultState(items)
  }
}

export function saveLibraryState(state: LabLibraryState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function createFolder(
  state: LabLibraryState,
  name: string,
  parentId: string | null = null,
): LabLibraryState {
  const id = `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  return {
    ...state,
    folders: [...state.folders, { id, name, parentId }],
  }
}

export function renameFolder(
  state: LabLibraryState,
  folderId: string,
  name: string,
): LabLibraryState {
  return {
    ...state,
    folders: state.folders.map((f) =>
      f.id === folderId ? { ...f, name } : f,
    ),
  }
}

export function deleteFolder(
  state: LabLibraryState,
  folderId: string,
): LabLibraryState {
  const remove = new Set<string>()
  const walk = (id: string) => {
    remove.add(id)
    for (const f of state.folders) {
      if (f.parentId === id) walk(f.id)
    }
  }
  walk(folderId)
  const placement = { ...state.placement }
  for (const [skillId, fid] of Object.entries(placement)) {
    if (remove.has(fid)) delete placement[skillId]
  }
  return {
    folders: state.folders.filter((f) => !remove.has(f.id)),
    placement,
  }
}

export function moveSkillToFolder(
  state: LabLibraryState,
  skillId: number,
  folderId: string | null,
): LabLibraryState {
  const placement = { ...state.placement }
  const key = String(skillId)
  if (folderId == null) delete placement[key]
  else placement[key] = folderId
  return { ...state, placement }
}
