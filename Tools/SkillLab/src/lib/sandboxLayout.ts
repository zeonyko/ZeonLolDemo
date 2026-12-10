import {
  defaultSandboxUnits,
  type SandboxUnit,
} from '../sim/sandbox'

const KEY = 'skilllab.sandboxLayout.v1'

export interface SandboxLayoutState {
  units: SandboxUnit[]
  facing: number
  autoAim: boolean
  /** 是否用户明确存过 autoAim；没有则按技能瞄准模式给默认 */
  hasAutoAim?: boolean
  lockedTargetId?: string | null
}

export function loadSandboxLayout(skillId?: number): SandboxLayoutState {
  const fallback: SandboxLayoutState = {
    units: defaultSandboxUnits(),
    facing: 0,
    autoAim: true,
    hasAutoAim: false,
    lockedTargetId: 'e1',
  }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const all = JSON.parse(raw) as Record<string, SandboxLayoutState>
    const saved = skillId != null ? all[String(skillId)] : undefined
    if (!saved?.units?.length) return fallback
    const defaults = defaultSandboxUnits()
    const units = defaults.map((d) => {
      const found = saved.units.find((u) => u.id === d.id)
      if (!found) return { ...d }
      return {
        ...d,
        ...found,
        maxHp: d.maxHp,
        hp: d.maxHp,
      }
    })
    return {
      units,
      facing: Number.isFinite(saved.facing) ? saved.facing : 0,
      autoAim: saved.autoAim !== false,
      hasAutoAim: saved.hasAutoAim === true || typeof saved.autoAim === 'boolean',
      lockedTargetId: saved.lockedTargetId ?? 'e1',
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
      hasAutoAim: true,
      lockedTargetId: state.lockedTargetId ?? null,
    }
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}
