import type {
  HitEffectPayload,
  HitFeedbackSignal,
  SkillAreaPayload,
  SkillShapePayload,
} from '../types/skill'

/** 对齐 Shared ProjectileConfig / ProjectileConfigFile */
export interface ProjectileImpactPayload {
  AttackType?: string
  CasterFeedbackType?: string
  ShapeHits?: Array<{
    Name?: string
    Anchor?: Record<string, number>
    Shape?: SkillShapePayload
    Effect?: HitEffectPayload
    Feedback?: HitFeedbackSignal
  }>
}

export interface ProjectileLogic {
  ProjectileId: number
  Name: string
  Width: number
  Speed: number
  MaxDistance: number
  MaxTargets: number
  PierceCount: number
  BoltCount: number
  SpreadDegrees: number
  /** 旧扁平字段，仍可能出现在 JSON */
  HasImpact?: boolean
  ImpactRadius?: number
  VfxKey?: string
  VfxColorR?: number
  VfxColorG?: number
  VfxColorB?: number
  VfxColorA?: number
  VfxScaleX?: number
  VfxScaleY?: number
  VfxYLift?: number
  ImpactDelay?: number
  CollisionShape?: SkillShapePayload | null
  HitEffect?: HitEffectPayload | null
  HitFeedback?: HitFeedbackSignal | null
  Impact?: ProjectileImpactPayload | null
  SpawnAreaOnHit?: boolean
  GroundArea?: SkillAreaPayload | null
}

export interface ProjectilePresentation {
  ProjectileId: number
  VfxKey: string
  VfxColorR: number
  VfxColorG: number
  VfxColorB: number
  VfxColorA: number
  VfxScaleX: number
  VfxScaleY: number
  VfxYLift: number
}

export interface ProjectileFile {
  Logic: ProjectileLogic
  Presentation?: ProjectilePresentation | null
}

export interface ProjectileListItem {
  id: number
  name: string
  fileName: string
  file: ProjectileFile
  /** 会话内新建/复制，尚未落盘 */
  ephemeral?: boolean
}

const modules = import.meta.glob<ProjectileFile>(
  '../../../../Config/Projectiles/Projectile_*.json',
  { eager: true, import: 'default' },
)

export function loadProjectileCatalog(): ProjectileListItem[] {
  const items: ProjectileListItem[] = []
  for (const [path, file] of Object.entries(modules)) {
    if (!file?.Logic) continue
    items.push({
      id: file.Logic.ProjectileId,
      name: file.Logic.Name || `Projectile ${file.Logic.ProjectileId}`,
      fileName: path.split('/').pop() ?? path,
      file: structuredClone(file),
    })
  }
  return items.sort((a, b) => a.id - b.id)
}

export const projectileCatalog = loadProjectileCatalog()

export function cloneProjectile(file: ProjectileFile): ProjectileFile {
  return structuredClone(file)
}

export function defaultPresentation(id: number): ProjectilePresentation {
  return {
    ProjectileId: id,
    VfxKey: 'Vfx_HeroBolt',
    VfxColorR: 0.9,
    VfxColorG: 0.9,
    VfxColorB: 1,
    VfxColorA: 0.95,
    VfxScaleX: 0.5,
    VfxScaleY: 0.5,
    VfxYLift: 1,
  }
}

export function createBlankProjectile(id: number, name = '新子弹'): ProjectileFile {
  return {
    Logic: {
      ProjectileId: id,
      Name: name,
      Width: 0.6,
      Speed: 14,
      MaxDistance: 8,
      MaxTargets: 1,
      PierceCount: 1,
      BoltCount: 1,
      SpreadDegrees: 0,
      ImpactDelay: 0,
      CollisionShape: {
        ShapeType: 1,
        SizeX: 0.3,
        SizeY: 0,
        SizeZ: 0,
        OffsetX: 0,
        OffsetY: 0,
        OffsetZ: 0,
      },
      HitEffect: {
        Damage: {
          BaseDamage: 0,
          Coefficient: 1,
          DamageType: 0,
        },
        TargetBuffs: [],
      },
      HitFeedback: {
        AttackType: '',
        CasterFeedbackType: '',
      },
      Impact: null,
      SpawnAreaOnHit: false,
      GroundArea: null,
    },
    Presentation: defaultPresentation(id),
  }
}

export function duplicateProjectile(
  source: ProjectileFile,
  newId: number,
): ProjectileFile {
  const next = cloneProjectile(source)
  next.Logic.ProjectileId = newId
  next.Logic.Name = `${source.Logic.Name || '子弹'} 副本`
  if (next.Presentation) {
    next.Presentation.ProjectileId = newId
  } else {
    next.Presentation = defaultPresentation(newId)
  }
  return next
}

export function nextProjectileId(
  items: Array<{ id: number }>,
  prefer = 3000,
): number {
  const used = new Set(items.map((i) => i.id))
  let id = prefer
  while (used.has(id)) id += 1
  return id
}

export function findProjectile(
  id: number,
  overrides?: Record<number, ProjectileFile>,
  extras?: ProjectileListItem[],
): ProjectileListItem | undefined {
  if (overrides?.[id]) {
    const file = overrides[id]
    return {
      id,
      name: file.Logic.Name || `Projectile ${id}`,
      fileName: `Projectile_${id}.json`,
      file,
    }
  }
  const fromExtra = extras?.find((p) => p.id === id)
  if (fromExtra) {
    return {
      ...fromExtra,
      file: overrides?.[id] ?? fromExtra.file,
    }
  }
  const base = projectileCatalog.find((p) => p.id === id)
  if (!base) return undefined
  if (overrides?.[id]) {
    return { ...base, file: overrides[id], name: overrides[id].Logic.Name }
  }
  return base
}

export function mergeProjectileLibrary(
  extras: ProjectileListItem[],
  drafts: Record<number, ProjectileFile>,
): ProjectileListItem[] {
  const map = new Map<number, ProjectileListItem>()
  for (const item of projectileCatalog) {
    map.set(item.id, {
      ...item,
      file: drafts[item.id] ?? item.file,
      name: (drafts[item.id] ?? item.file).Logic.Name || item.name,
    })
  }
  for (const item of extras) {
    map.set(item.id, {
      ...item,
      file: drafts[item.id] ?? item.file,
      name: (drafts[item.id] ?? item.file).Logic.Name || item.name,
    })
  }
  return [...map.values()].sort((a, b) => a.id - b.id)
}

export function skillsUsingProjectile(
  skills: Array<{ id: number; name: string; file: { Logic?: { Clips?: Array<{ Hit?: { ProjectileSpawns?: Array<{ ProjectileId: number }> } }> } } }>,
  projectileId: number,
) {
  return skills.filter((s) =>
    (s.file.Logic?.Clips ?? []).some((c) =>
      (c.Hit?.ProjectileSpawns ?? []).some((p) => p.ProjectileId === projectileId),
    ),
  )
}
