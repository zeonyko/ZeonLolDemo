import {
  defaultSandboxUnits,
  type SandboxUnit,
} from '../sim/sandbox'

const KEY = 'skilllab.sandboxLayout.v1'

export interface SandboxLayoutState {
  units: SandboxUnit[]
  facing: number
  autoAim: boolean
}

export function loadSandboxLayout(skillId?: number): SandboxLayoutState {
  const fallback: SandboxLayoutState = {
    units: defaultSandboxUnits(),
    facing: 0,
    autoAim: true,
  }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const all = JSON.parse(raw) as Record<string, SandboxLayoutState>
    const saved = skillId != null ? all[String(skillId)] : undefined
    if (!saved?.units?.length) return fallback
    // 合并默认单位，避免缺员
    const defaults = defaultSandboxUnits()
    const units = defaults.map((d) => {
      const found = saved.units.find((u) => u.id === d.id)
      if (!found) return { ...d }
      return {
        ...d,
        ...found,
        maxHp: d.maxHp,
        hp: d.maxHp, // 站位布局不保存残血，避免脏状态
      }
    })
    return {
      units,
      facing: Number.isFinite(saved.facing) ? saved.facing : 0,
      autoAim: saved.autoAim !== false,
    }
  } catch {
    return fallback
  }
}

export function saveSandboxLayout(
  skillId: number,
  state: SandboxLayoutState,
) {
  try {
    const raw = localStorage.getItem(KEY)
    const all = raw ? (JSON.parse(raw) as Record<string, SandboxLayoutState>) : {}
    all[String(skillId)] = {
      units: state.units.map((u) => ({
        ...u,
        hp: u.maxHp,
      })),
      facing: state.facing,
      autoAim: state.autoAim,
    }
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}
