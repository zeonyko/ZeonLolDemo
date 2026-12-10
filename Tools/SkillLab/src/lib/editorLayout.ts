const KEY = 'skilllab.editorLayout.v1'

export interface EditorLayoutState {
  libraryWidth: number
  inspectorWidth: number
  debugHeight: number
  libraryCollapsed: boolean
  inspectorCollapsed: boolean
  debugCollapsed: boolean
  debugMaximized: boolean
  settingsCollapsed: boolean
  showPresentation: boolean
  snapEnabled: boolean
  snapStep: number
}

export const DEFAULT_LAYOUT: EditorLayoutState = {
  libraryWidth: 190,
  inspectorWidth: 320,
  debugHeight: 160,
  libraryCollapsed: false,
  inspectorCollapsed: false,
  debugCollapsed: false,
  debugMaximized: false,
  settingsCollapsed: false,
  showPresentation: true,
  snapEnabled: true,
  snapStep: 0.05,
}

export function loadEditorLayout(): EditorLayoutState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_LAYOUT }
    const parsed = JSON.parse(raw) as Partial<EditorLayoutState>
    const merged = { ...DEFAULT_LAYOUT, ...parsed }
    // 丢弃旧版节点画布相关尺寸字段
    return {
      libraryWidth: merged.libraryWidth,
      inspectorWidth: merged.inspectorWidth,
      debugHeight: merged.debugHeight,
      libraryCollapsed: merged.libraryCollapsed,
      inspectorCollapsed: merged.inspectorCollapsed,
      debugCollapsed: merged.debugCollapsed,
      debugMaximized: merged.debugMaximized,
      settingsCollapsed: merged.settingsCollapsed ?? false,
      showPresentation: merged.showPresentation,
      snapEnabled: merged.snapEnabled,
      snapStep: merged.snapStep,
    }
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

