const KEY = 'skilllab.editorLayout.v1'

export interface EditorLayoutState {
  libraryWidth: number
  inspectorWidth: number
  timelineHeight: number
  debugHeight: number
  libraryCollapsed: boolean
  inspectorCollapsed: boolean
  debugCollapsed: boolean
  debugMaximized: boolean
  showPresentation: boolean
  snapEnabled: boolean
  snapStep: number
}

export const DEFAULT_LAYOUT: EditorLayoutState = {
  libraryWidth: 190,
  inspectorWidth: 300,
  timelineHeight: 280,
  debugHeight: 160,
  libraryCollapsed: false,
  inspectorCollapsed: false,
  debugCollapsed: false,
  debugMaximized: false,
  showPresentation: false,
  snapEnabled: true,
  snapStep: 0.05,
}

export function loadEditorLayout(): EditorLayoutState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_LAYOUT }
    return { ...DEFAULT_LAYOUT, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_LAYOUT }
  }
}

export function saveEditorLayout(state: EditorLayoutState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* ignore */
  }
}

const POS_KEY = 'skilllab.nodePositions.v1'

export type NodePositions = Record<string, { x: number; y: number }>

export function loadNodePositions(skillId: number): NodePositions {
  try {
    const raw = localStorage.getItem(POS_KEY)
    if (!raw) return {}
    const all = JSON.parse(raw) as Record<string, NodePositions>
    return all[String(skillId)] ?? {}
  } catch {
    return {}
  }
}

export function saveNodePositions(skillId: number, positions: NodePositions) {
  try {
    const raw = localStorage.getItem(POS_KEY)
    const all = raw ? (JSON.parse(raw) as Record<string, NodePositions>) : {}
    all[String(skillId)] = positions
    localStorage.setItem(POS_KEY, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}
