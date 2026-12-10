import { cloneSkill, type SkillConfigFile } from '../types/skill'

/** 统一编辑历史：仅记录技能数据变更，不含选中态 */
export function useSkillHistory() {
  // implemented as plain helpers for App to call without hook complexity in tests
}

export class SkillHistory {
  private past: SkillConfigFile[] = []
  private future: SkillConfigFile[] = []
  private limit: number

  constructor(limit = 80) {
    this.limit = limit
  }

  clear() {
    this.past = []
    this.future = []
  }

  /** 在变更前压入当前快照 */
  push(current: SkillConfigFile) {
    this.past.push(cloneSkill(current))
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
  }

  canUndo() {
    return this.past.length > 0
  }

  canRedo() {
    return this.future.length > 0
  }

  undo(current: SkillConfigFile): SkillConfigFile | null {
    if (!this.past.length) return null
    this.future.push(cloneSkill(current))
    return this.past.pop() ?? null
  }

  redo(current: SkillConfigFile): SkillConfigFile | null {
    if (!this.future.length) return null
    this.past.push(cloneSkill(current))
    return this.future.pop() ?? null
  }
}
