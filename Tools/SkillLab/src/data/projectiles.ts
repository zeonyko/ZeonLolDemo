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
  HasImpact?: boolean
  ImpactRadius?: number
  HitEffect?: {
    Damage?: { BaseDamage: number; Coefficient: number; DamageType: number }
    TargetBuffs?: unknown[]
  }
}

export interface ProjectileFile {
  Logic: ProjectileLogic
  Presentation?: Record<string, unknown>
}

export interface ProjectileListItem {
  id: number
  name: string
  fileName: string
  file: ProjectileFile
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
      file,
    })
  }
  return items.sort((a, b) => a.id - b.id)
}

export const projectileCatalog = loadProjectileCatalog()

export function findProjectile(id: number): ProjectileListItem | undefined {
  return projectileCatalog.find((p) => p.id === id)
}
