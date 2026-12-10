import type { SkillClip, SkillConfigFile, SkillShapeHitPayload } from '../types/skill'
import { clipEnd, skillDuration } from '../types/skill'
import { buffName } from '../data/buffs'

export type Faction = 'self' | 'enemy' | 'ally' | 'neutral'

export interface SandboxUnit {
  id: string
  label: string
  faction: Faction
  x: number
  y: number
  hp: number
  maxHp: number
}

export interface AppliedBuff {
  unitId: string
  buffId: number
  name: string
  until: number
}

export interface HitFlash {
  unitId: string
  amount: number
  at: number
}

export interface ActiveShape {
  hit: SkillShapeHitPayload
  bornAt: number
  expiresAt: number
  relation: number
}

export interface SandboxFrame {
  time: number
  duration: number
  units: SandboxUnit[]
  casterId: string
  facing: number
  activeShapes: ActiveShape[]
  buffs: AppliedBuff[]
  flashes: HitFlash[]
  lastKey: string
  projectiles: Array<{ x0: number; y0: number; x1: number; y1: number; t: number }>
}

export interface SandboxModel {
  duration: number
  castRange: number
  name: string
  skillId: number
  logicClips: Array<SkillClip & { index: number }>
  baseUnits: SandboxUnit[]
}

export const FACTION_LABEL: Record<Faction, string> = {
  self: '自身',
  enemy: '敌军',
  ally: '友军',
  neutral: '中立',
}

export const FACTION_COLOR: Record<Faction, string> = {
  self: '#3dd6c6',
  enemy: '#ff7a90',
  ally: '#6ea8fe',
  neutral: '#c9a227',
}

/** Relation: 0 self / 1 ally / 2 enemy — neutral never matches enemy/ally filters */
function factionMatchesRelation(faction: Faction, relation: number): boolean {
  if (relation === 0) return faction === 'self'
  if (relation === 1) return faction === 'ally'
  if (relation === 2) return faction === 'enemy'
  return false
}

export function defaultSandboxUnits(): SandboxUnit[] {
  return [
    { id: 'caster', label: 'P', faction: 'self', x: 0, y: 0, hp: 1000, maxHp: 1000 },
    { id: 'e1', label: '01', faction: 'enemy', x: 3.2, y: 0, hp: 800, maxHp: 800 },
    { id: 'e2', label: '02', faction: 'enemy', x: 2.4, y: 1.4, hp: 800, maxHp: 800 },
    { id: 'e3', label: '03', faction: 'enemy', x: 2.4, y: -1.4, hp: 800, maxHp: 800 },
    { id: 'a1', label: 'A1', faction: 'ally', x: -1.2, y: 1.6, hp: 900, maxHp: 900 },
    { id: 'n1', label: 'N1', faction: 'neutral', x: 1.0, y: -2.2, hp: 600, maxHp: 600 },
  ]
}

export function buildSandboxModel(file: SkillConfigFile): SandboxModel {
  return {
    duration: skillDuration(file),
    castRange: file.Logic.CastRange ?? 0,
    name: file.Logic.Name,
    skillId: file.Logic.SkillId,
    logicClips: (file.Logic.Clips ?? []).map((c, index) => ({ ...c, index })),
    baseUnits: defaultSandboxUnits(),
  }
}

function applyMotion(
  units: SandboxUnit[],
  casterId: string,
  clip: SkillClip,
): void {
  const distance = clip.Motion?.Distance ?? 0
  if (distance <= 0) return
  const caster = units.find((u) => u.id === casterId)
  const target = units.find((u) => u.faction === 'enemy')
  if (!caster || !target) return
  const dx = target.x - 0
  const dy = target.y - 0
  const len = Math.hypot(dx, dy) || 1
  caster.x = (dx / len) * distance
  caster.y = (dy / len) * distance
}

function estimateDamage(
  fileDamage: number,
  hit: SkillShapeHitPayload,
): number {
  const dmg = hit.Effect?.Damage
  if (!dmg) return fileDamage
  const base = dmg.BaseDamage > 0 ? dmg.BaseDamage : fileDamage
  return Math.round(base * (dmg.Coefficient || 1))
}

function pointInShape(
  px: number,
  py: number,
  ox: number,
  oy: number,
  facing: number,
  shape: SkillShapeHitPayload['Shape'],
): boolean {
  const dx = px - ox
  const dy = py - oy
  const lx = Math.cos(-facing) * dx - Math.sin(-facing) * dy
  const ly = Math.sin(-facing) * dx + Math.cos(-facing) * dy
  const type = shape.ShapeType
  if (type === 1) {
    const r = Math.max(shape.SizeX, 0.2)
    return lx * lx + ly * ly <= r * r
  }
  if (type === 2) {
    const r = Math.max(shape.SizeX, 0.2)
    const half = ((shape.SizeY || 90) * Math.PI) / 180 / 2
    const ang = Math.atan2(ly, lx)
    return Math.hypot(lx, ly) <= r && Math.abs(ang) <= half
  }
  const hw = Math.max(shape.SizeX, 0.2) * 0.5
  const hh = Math.max(shape.SizeY || shape.SizeX, 0.2) * 0.5
  return Math.abs(lx) <= hw && Math.abs(ly) <= hh
}

export function sampleSandbox(
  model: SandboxModel,
  time: number,
  baseDamage: number,
  unitsOverride?: SandboxUnit[],
): SandboxFrame {
  const t = Math.max(0, Math.min(time, model.duration))
  const units = structuredClone(unitsOverride ?? model.baseUnits)
  const caster = units.find((u) => u.faction === 'self')!
  const casterId = caster.id
  const buffs: AppliedBuff[] = []
  const flashes: HitFlash[] = []
  const activeShapes: ActiveShape[] = []
  const projectiles: SandboxFrame['projectiles'] = []
  let lastKey = ''
  let facing = 0

  const primaryEnemy = units.find((u) => u.faction === 'enemy')
  if (primaryEnemy) {
    facing = Math.atan2(primaryEnemy.y - caster.y, primaryEnemy.x - caster.x)
  }

  for (const clip of model.logicClips) {
    if (clip.Time > t) continue
    lastKey = clip.Key
    if (clip.Track === 12 || clip.Motion) applyMotion(units, casterId, clip)

    const liveCaster = units.find((u) => u.id === casterId)!
    if (primaryEnemy) {
      facing = Math.atan2(
        primaryEnemy.y - liveCaster.y,
        primaryEnemy.x - liveCaster.x,
      )
    }

    if (clip.Hit?.CasterBuffs?.length) {
      for (const b of clip.Hit.CasterBuffs) {
        buffs.push({
          unitId: casterId,
          buffId: b.BuffId,
          name: buffName(b.BuffId),
          until: clip.Time + (b.OverrideDuration || 2),
        })
      }
    }

    if (clip.Hit?.ShapeHits?.length) {
      for (const hit of clip.Hit.ShapeHits) {
        const relation = hit.Anchor?.Relation ?? 2
        activeShapes.push({
          hit,
          bornAt: clip.Time,
          expiresAt: clipEnd(clip) + 0.28,
          relation,
        })
        const ox =
          liveCaster.x +
          Math.cos(facing) * (hit.Shape.OffsetZ || 0) -
          Math.sin(facing) * (hit.Shape.OffsetX || 0)
        const oy =
          liveCaster.y +
          Math.sin(facing) * (hit.Shape.OffsetZ || 0) +
          Math.cos(facing) * (hit.Shape.OffsetX || 0)

        const maxTargets = hit.Anchor?.MaxTargetCount || 99
        let hitCount = 0
        for (const unit of units) {
          if (unit.id === casterId) continue
          if (!factionMatchesRelation(unit.faction, relation)) continue
          if (!pointInShape(unit.x, unit.y, ox, oy, facing, hit.Shape)) continue
          if (hitCount >= maxTargets) break
          hitCount += 1
          const amount = estimateDamage(baseDamage, hit)
          unit.hp = Math.max(0, unit.hp - amount)
          flashes.push({ unitId: unit.id, amount, at: clip.Time })
          for (const b of hit.Effect?.TargetBuffs ?? []) {
            buffs.push({
              unitId: unit.id,
              buffId: b.BuffId,
              name: buffName(b.BuffId),
              until: clip.Time + (b.OverrideDuration || 2),
            })
          }
        }
      }
    }

    if (clip.Hit?.ProjectileSpawns?.length) {
      const target = units.find((u) => u.faction === 'enemy')
      if (target) {
        projectiles.push({
          x0: liveCaster.x,
          y0: liveCaster.y,
          x1: target.x,
          y1: target.y,
          t: clip.Time,
        })
        // approximate lock-on impact shortly after spawn
        if (t >= clip.Time + 0.12) {
          flashes.push({
            unitId: target.id,
            amount: baseDamage,
            at: clip.Time + 0.12,
          })
          target.hp = Math.max(0, target.hp - baseDamage)
        }
      }
    }
  }

  return {
    time: t,
    duration: model.duration,
    units,
    casterId,
    facing,
    activeShapes: activeShapes.filter((s) => t <= s.expiresAt),
    buffs: buffs.filter((b) => t <= b.until),
    flashes: flashes.filter((f) => t - f.at < 0.45),
    lastKey,
    projectiles: projectiles.filter((p) => t - p.t < 0.35),
  }
}
