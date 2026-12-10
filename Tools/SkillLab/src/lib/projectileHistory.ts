import type { ProjectileFile } from '../data/projectiles'

/** 子弹草稿撤销栈（与技能 History 同用法） */
export class ProjectileHistory {
  private undoStack: ProjectileFile[] = []
  private redoStack: ProjectileFile[] = []

  clear() {
    this.undoStack = []
    this.redoStack = []
  }

  push(current: ProjectileFile) {
    this.undoStack.push(structuredClone(current))
    this.redoStack = []
  }

  canUndo() {
    return this.undoStack.length > 0
  }

  canRedo() {
    return this.redoStack.length > 0
  }

  undo(current: ProjectileFile): ProjectileFile | null {
    const prev = this.undoStack.pop()
    if (!prev) return null
    this.redoStack.push(structuredClone(current))
    return prev
  }

  redo(current: ProjectileFile): ProjectileFile | null {
    const next = this.redoStack.pop()
    if (!next) return null
    this.undoStack.push(structuredClone(current))
    return next
  }
}
