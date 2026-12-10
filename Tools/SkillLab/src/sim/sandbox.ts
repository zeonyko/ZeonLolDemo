import { buffName } from '../data/buffs'
import {
  findProjectile,
  type ProjectileFile,
} from '../data/projectiles'
import type { SkillClip, SkillConfigFile, SkillShapeHitPayload } from '../types/skill'
import { clipEnd, skillDuration } from '../types/skill'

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
  x: number
  y: number
  /** 同帧多段伤害错开 */
  stack: number
  /** damage=结算伤害；capped=在判定内但被 MaxTargetCount 挡掉 */
  kind?: 'damage' | 'capped'
}

export interface ActiveShape {
  hit: SkillShapeHitPayload
  bornAt: number
  expiresAt: number
  relation: number
}

export interface LiveProjectile {
  id: string
  projectileId: number
  name: string
  x0: number
  y0: number
  x1: number
  y1: number
  x: number
  y: number
  progress: number
  bornAt: number
  impactAt: number
  width: number
  impacted: boolean
}

export interface ActiveArea {
  name: string
  x: number
  y: number
  radius: number
  bornAt: number
  expiresAt: number
}

export interface HitLogEntry {
  at: number
  unitId: string
  label: string
  amount: number
  source: string
  kind: 'damage' | 'capped'
}

export interface SandboxFrame {
  time: number
  duration: number
  units: SandboxUnit[]
  /** 播放前站位（布局层），用于幽灵标记，播放不会改它 */
  placement: SandboxUnit[]
  casterId: string
  facing: number
  castRange: number
  lockedTargetId: string | null
  aimMode: 'lock' | 'direction' | 'point' | 'self'
  activeShapes: ActiveShape[]
  areas: ActiveArea[]
  buffs: AppliedBuff[]
  flashes: HitFlash[]
  /** 截至当前时刻的命中流水（调试用） */
  hitLog: HitLogEntry[]
  lastKey: string
  projectiles: LiveProjectile[]
}

export interface SandboxModel {
  /** 含弹道/Buff 余波的预览总长 */
  duration: number
  /** 纯技能时间轴结束（不含余波） */
  logicDuration: number
  castRange: number
  /** 0 自身 / 1 单体 / 2 落点 / 3 方向 */
  allowedTargets: number
  isAutoAttack: boolean
  /** AllowedTargets===1：必须锁目标，弹道追目标 */
  isSingleTarget: boolean
  /** 方向/落点技：弹道/判定跟施法朝向 */
  needsAimDirection: boolean
  name: string
  skillId: number
  logicClips: Array<SkillClip & { index: number }>
  baseUnits: SandboxUnit[]
  hasShapeHits: boolean
  hasAreaSpawns: boolean
  hasProjectiles: boolean
  /** 主弹道宽度，方向走廊预览用 */
  projectileWidth: number
  /** 会话内子弹草稿，预览优先读这里 */
  projectileOverrides?: Record<number, ProjectileFile>
}

/** 预览图层：语义不同，默认按技能内容开关 */
export interface PreviewOverlayFlags {
  castRange: boolean
  hitShapes: boolean
  searchRadius: boolean
  areas: boolean
  projectiles: boolean
  damageFloat: boolean
}

export function defaultPreviewOverlays(
  model: Pick<
    SandboxModel,
    'castRange' | 'allowedTargets' | 'hasShapeHits' | 'hasAreaSpawns' | 'hasProjectiles'
  >,
): PreviewOverlayFlags {
  // 自身技通常不需要施法圈；CastRange<=0 也不画
  const castRangeUseful =
    model.castRange > 0 && model.allowedTargets !== 0
  return {
    castRange: castRangeUseful,
    hitShapes: model.hasShapeHits,
    searchRadius: model.hasShapeHits,
    areas: model.hasAreaSpawns,
    projectiles: model.hasProjectiles,
    damageFloat:
      model.hasShapeHits || model.hasAreaSpawns || model.hasProjectiles,
  }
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
    // 敌军：前排弧线 + 后排
    { id: 'e1', label: '01', faction: 'enemy', x: 3.2, y: 0, hp: 800, maxHp: 800 },
    { id: 'e2', label: '02', faction: 'enemy', x: 2.6, y: 1.5, hp: 800, maxHp: 800 },
    { id: 'e3', label: '03', faction: 'enemy', x: 2.6, y: -1.5, hp: 800, maxHp: 800 },
    { id: 'e4', label: '04', faction: 'enemy', x: 4.4, y: 0.9, hp: 800, maxHp: 800 },
    { id: 'e5', label: '05', faction: 'enemy', x: 4.4, y: -0.9, hp: 800, maxHp: 800 },
    { id: 'e6', label: '06', faction: 'enemy', x: 5.6, y: 0, hp: 750, maxHp: 750 },
    // 友军
    { id: 'a1', label: 'A1', faction: 'ally', x: -1.4, y: 1.8, hp: 900, maxHp: 900 },
    { id: 'a2', label: 'A2', faction: 'ally', x: -1.4, y: -1.8, hp: 900, maxHp: 900 },
    { id: 'a3', label: 'A3', faction: 'ally', x: -2.6, y: 0.4, hp: 900, maxHp: 900 },
    // 中立
    { id: 'n1', label: 'N1', faction: 'neutral', x: 1.2, y: -2.6, hp: 600, maxHp: 600 },
    { id: 'n2', label: 'N2', faction: 'neutral', x: 0.2, y: -3.2, hp: 600, maxHp: 600 },
    { id: 'n3', label: 'N3', faction: 'neutral', x: 2.2, y: -3.0, hp: 550, maxHp: 550 },
  ]
}

/** 在场景里追加一个单位（敌军/友军/中立） */
export function createSandboxUnit(
  units: SandboxUnit[],
  faction: Exclude<Faction, 'self'>,
  near?: { x: number; y: number },
): SandboxUnit {
  const prefix = faction === 'enemy' ? 'e' : faction === 'ally' ? 'a' : 'n'
  const labelPrefix = faction === 'enemy' ? '' : faction === 'ally' ? 'A' : 'N'
  let maxN = 0
  for (const u of units) {
    if (!u.id.startsWith(prefix)) continue
    const n = Number(u.id.slice(prefix.length))
    if (Number.isFinite(n)) maxN = Math.max(maxN, n)
  }
  const index = maxN + 1
  const label =
    faction === 'enemy'
      ? String(index).padStart(2, '0')
      : `${labelPrefix}${index}`
  const origin = near ?? { x: 0, y: 0 }
  const angle = ((index * 2.4) % (Math.PI * 2)) - Math.PI
  const dist =
    faction === 'enemy' ? 3.2 + (index % 3) * 0.7 : 2.2 + (index % 2) * 0.6
  const hp = faction === 'enemy' ? 800 : faction === 'ally' ? 900 : 600
  return {
    id: `${prefix}${index}`,
    label,
    faction,
    x: origin.x + Math.cos(angle) * dist,
    y: origin.y + Math.sin(angle) * dist,
    hp,
    maxHp: hp,
  }
}

export function buildSandboxModel(
  file: SkillConfigFile,
  projectileOverrides?: Record<number, ProjectileFile>,
): SandboxModel {
  const logicClips = (file.Logic.Clips ?? []).map((c, index) => ({
    ...c,
    index,
  }))
  const allowedTargets = file.Logic.AllowedTargets ?? 1
  const isAutoAttack = !!file.Logic.IsAutoAttack
  // 对齐 Shared：锁敌 = AllowedTargets 单体；方向/落点才需要朝向瞄准
  const isSingleTarget = allowedTargets === 1
  const needsAimDirection =
    !isSingleTarget && (allowedTargets === 2 || allowedTargets === 3)
  const baseDuration = skillDuration(file)
  const resolve = (id: number) => findProjectile(id, projectileOverrides)
  // 弹道 / Buff 往往比技能轴更长：预览要播完余波，否则时间停住 Buff 会「冻」在头顶
  let projectileTail = 0
  let buffTail = 0
  const bumpBuff = (at: number, overrideDuration?: number) => {
    const dur =
      overrideDuration != null && overrideDuration > 0 ? overrideDuration : 2
    buffTail = Math.max(buffTail, at + dur)
  }
  for (const clip of logicClips) {
    for (const spawn of clip.Hit?.ProjectileSpawns ?? []) {
      const logic = resolve(spawn.ProjectileId)?.file.Logic
      const speed = Math.max(logic?.Speed ?? 14, 1)
      const maxDistance = logic?.MaxDistance ?? 12
      const flight = maxDistance / speed
      projectileTail = Math.max(
        projectileTail,
        clip.Time + flight + 0.35,
      )
      // 飞过单位才上 Buff，最晚按满程估算
      for (const b of logic?.HitEffect?.TargetBuffs ?? []) {
        const od =
          typeof b === 'object' && b && 'OverrideDuration' in b
            ? Number((b as { OverrideDuration?: number }).OverrideDuration)
            : 0
        bumpBuff(clip.Time + flight, od)
      }
    }
    for (const b of clip.Hit?.CasterBuffs ?? []) {
      bumpBuff(clip.Time, b.OverrideDuration)
    }
    for (const hit of clip.Hit?.ShapeHits ?? []) {
      for (const b of hit.Effect?.TargetBuffs ?? []) {
        bumpBuff(clip.Time, b.OverrideDuration)
      }
    }
  }
  return {
    duration: Math.max(baseDuration, projectileTail, buffTail + 0.05),
    logicDuration: baseDuration,
    castRange: file.Logic.CastRange ?? 0,
    allowedTargets,
    isAutoAttack,
    isSingleTarget,
    needsAimDirection,
    name: file.Logic.Name,
    skillId: file.Logic.SkillId,
    logicClips,
    baseUnits: defaultSandboxUnits(),
    hasShapeHits: logicClips.some((c) => !!c.Hit?.ShapeHits?.length),
    hasAreaSpawns: logicClips.some((c) => !!c.Hit?.AreaSpawns?.length),
    hasProjectiles: logicClips.some((c) => !!c.Hit?.ProjectileSpawns?.length),
    projectileWidth: (() => {
      for (const clip of logicClips) {
        for (const spawn of clip.Hit?.ProjectileSpawns ?? []) {
          const w = resolve(spawn.ProjectileId)?.file.Logic?.Width
          if (w && w > 0) return w
        }
      }
      return 0.8
    })(),
    projectileOverrides,
  }
}

/** 相对开场站位位移，不再吸附到世界原点 */
function applyMotion(
  units: SandboxUnit[],
  casterId: string,
  clip: SkillClip,
  facing: number,
  start: { x: number; y: number },
): void {
  const distance = clip.Motion?.Distance ?? 0
  if (distance <= 0) return
  const caster = units.find((u) => u.id === casterId)
  if (!caster) return
  const target = units.find((u) => u.faction === 'enemy')
  let dirX = Math.cos(facing)
  let dirY = Math.sin(facing)
  if (target) {
    dirX = target.x - start.x
    dirY = target.y - start.y
  }
  const len = Math.hypot(dirX, dirY) || 1
  caster.x = start.x + (dirX / len) * distance
  caster.y = start.y + (dirY / len) * distance
}

function estimateDamage(
  fileDamage: number,
  hit?: SkillShapeHitPayload | null,
): number {
  const dmg = hit?.Effect?.Damage
  if (!dmg) return Math.max(1, Math.round(fileDamage))
  const base = dmg.BaseDamage > 0 ? dmg.BaseDamage : fileDamage
  return Math.max(1, Math.round(base * (dmg.Coefficient || 1)))
}

/**
 * 与 Shared/Logic/Combat/ShapeOverlap.cs 对齐：
 * - lx = 朝向纵深（forward），ly = 侧向
 * - 盒子：从原点沿朝向 [0, SizeX]，侧向宽度 SizeY（不是围着原点居中）
 * - 圆/扇：SizeX 为半径，扇形 SizeY 为角度
 */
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
  // lx = forward，ly = lateral（与 ShapeOverlap localZ / localX 一致）
  const lx = Math.cos(facing) * dx + Math.sin(facing) * dy
  const ly = -Math.sin(facing) * dx + Math.cos(facing) * dy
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
  const length = Math.max(shape.SizeX, 0.2)
  const halfWid = Math.max(shape.SizeY || shape.SizeX, 0.2) * 0.5
  return Math.abs(ly) <= halfWid && lx >= -1e-4 && lx <= length
}

function pushFlash(
  flashes: HitFlash[],
  unit: SandboxUnit,
  amount: number,
  at: number,
  kind: HitFlash['kind'] = 'damage',
  hitLog?: HitLogEntry[],
  source?: string,
): void {
  const stack = flashes.filter(
    (f) => f.unitId === unit.id && Math.abs(f.at - at) < 0.02,
  ).length
  flashes.push({
    unitId: unit.id,
    amount,
    at,
    x: unit.x,
    y: unit.y,
    stack,
    kind,
  })
  hitLog?.push({
    at,
    unitId: unit.id,
    label: unit.label,
    amount,
    source: source ?? 'hit',
    kind: kind ?? 'damage',
  })
}

export function sampleSandbox(
  model: SandboxModel,
  time: number,
  baseDamage: number,
  unitsOverride?: SandboxUnit[],
  /** 手动朝向（弧度）；有值时不再自动朝向敌军 */
  facingOverride?: number | null,
  /** 锁定目标（普攻/单体）；方向技可忽略 */
  lockedTargetId?: string | null,
): SandboxFrame {
  const t = Math.max(0, Math.min(time, model.duration))
  const placement = structuredClone(unitsOverride ?? model.baseUnits)
  const units = structuredClone(placement)
  const caster = units.find((u) => u.faction === 'self')!
  const casterId = caster.id
  const casterStart = { x: caster.x, y: caster.y }
  const buffs: AppliedBuff[] = []
  const flashes: HitFlash[] = []
  const activeShapes: ActiveShape[] = []
  const projectiles: LiveProjectile[] = []
  const areas: ActiveArea[] = []
  const damagedByProjectile = new Set<string>()
  const hitLog: HitLogEntry[] = []
  let lastKey = ''
  let facing = 0

  const locked =
    (lockedTargetId
      ? units.find((u) => u.id === lockedTargetId)
      : undefined) ?? undefined
  const primaryEnemy =
    locked?.faction === 'enemy'
      ? locked
      : units.find((u) => u.faction === 'enemy')

  const useManualFacing =
    facingOverride != null && Number.isFinite(facingOverride)
  if (useManualFacing) {
    facing = facingOverride as number
  } else if (model.isSingleTarget && locked) {
    facing = Math.atan2(locked.y - caster.y, locked.x - caster.x)
  } else if (primaryEnemy) {
    facing = Math.atan2(primaryEnemy.y - caster.y, primaryEnemy.x - caster.x)
  }
  const castFacing = facing

  for (const clip of model.logicClips) {
    if (clip.Time > t) continue
    lastKey = clip.Key
    if (clip.Track === 12 || clip.Motion) {
      applyMotion(units, casterId, clip, castFacing, casterStart)
    }

    const liveCaster = units.find((u) => u.id === casterId)!
    if (!useManualFacing) {
      if (model.isSingleTarget && locked) {
        facing = Math.atan2(
          locked.y - liveCaster.y,
          locked.x - liveCaster.x,
        )
      } else if (primaryEnemy) {
        facing = Math.atan2(
          primaryEnemy.y - liveCaster.y,
          primaryEnemy.x - liveCaster.x,
        )
      }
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
          expiresAt: clipEnd(clip) + 0.35,
          relation,
        })
        // origin + OffsetX*right + OffsetZ*dir（同 ShapeOverlap）
        const dirX = Math.cos(facing)
        const dirY = Math.sin(facing)
        const rightX = Math.sin(facing)
        const rightY = -Math.cos(facing)
        const ox =
          liveCaster.x +
          (hit.Shape.OffsetX || 0) * rightX +
          (hit.Shape.OffsetZ || 0) * dirX
        const oy =
          liveCaster.y +
          (hit.Shape.OffsetX || 0) * rightY +
          (hit.Shape.OffsetZ || 0) * dirY

        // 0 / 未填：不限制人数；显式 1 表示单体
        const rawMax = hit.Anchor?.MaxTargetCount
        const maxTargets =
          rawMax == null || rawMax <= 0 ? 99 : rawMax

        const candidates = units
          .filter((unit) => {
            if (unit.id === casterId) return false
            if (!factionMatchesRelation(unit.faction, relation)) return false
            return pointInShape(unit.x, unit.y, ox, oy, facing, hit.Shape)
          })
          .map((unit) => ({
            unit,
            dist: Math.hypot(unit.x - ox, unit.y - oy),
          }))
          .sort((a, b) => a.dist - b.dist)

        candidates.forEach((entry, index) => {
          const { unit } = entry
          if (index >= maxTargets) {
            // 在判定体内，但被最大目标数挡住——预览里标出来，避免误以为没进框
            pushFlash(
              flashes,
              unit,
              0,
              clip.Time,
              'capped',
              hitLog,
              `Shape · ${hit.Shape?.ShapeType ?? '?'}`,
            )
            return
          }
          const amount = estimateDamage(baseDamage, hit)
          unit.hp = Math.max(0, unit.hp - amount)
          pushFlash(
            flashes,
            unit,
            amount,
            clip.Time,
            'damage',
            hitLog,
            `Shape · ${hit.Shape?.ShapeType ?? '?'}`,
          )
          for (const b of hit.Effect?.TargetBuffs ?? []) {
            buffs.push({
              unitId: unit.id,
              buffId: b.BuffId,
              name: buffName(b.BuffId),
              until: clip.Time + (b.OverrideDuration || 2),
            })
          }
        })
      }
    }

    if (clip.Hit?.AreaSpawns?.length) {
      for (const area of clip.Hit.AreaSpawns) {
        const radius =
          area.Shape?.SizeX ||
          area.Anchor?.SearchRadius ||
          1.2
        const aDirX = Math.cos(facing)
        const aDirY = Math.sin(facing)
        const aRightX = Math.sin(facing)
        const aRightY = -Math.cos(facing)
        const ox =
          liveCaster.x +
          (area.Shape?.OffsetX || 0) * aRightX +
          (area.Shape?.OffsetZ || 0) * aDirX
        const oy =
          liveCaster.y +
          (area.Shape?.OffsetX || 0) * aRightY +
          (area.Shape?.OffsetZ || 0) * aDirY
        const duration = Math.max(area.Duration || 0.5, 0.2)
        areas.push({
          name: area.Name || 'Area',
          x: ox,
          y: oy,
          radius,
          bornAt: clip.Time,
          expiresAt: clip.Time + duration,
        })
      }
    }

    if (clip.Hit?.ProjectileSpawns?.length) {
      for (let i = 0; i < clip.Hit.ProjectileSpawns.length; i += 1) {
        const spawn = clip.Hit.ProjectileSpawns[i]
        const catalog = findProjectile(
          spawn.ProjectileId,
          model.projectileOverrides,
        )
        const logic = catalog?.file.Logic
        const name = logic?.Name || `子弹 ${spawn.ProjectileId}`
        const speed = Math.max(logic?.Speed ?? 14, 1)
        const width = Math.max(logic?.Width ?? 0.2, 0.12)
        const maxDistance = logic?.MaxDistance ?? 12
        const maxTargets = Math.max(logic?.MaxTargets ?? 1, 1)
        const relation = spawn.Anchor?.Relation ?? 2
        const id = `p-${clip.index}-${i}-${spawn.ProjectileId}`

        const amount =
          logic?.HitEffect?.Damage != null
            ? Math.max(
                1,
                Math.round(
                  (logic.HitEffect.Damage.BaseDamage || baseDamage) *
                    (logic.HitEffect.Damage.Coefficient || 1),
                ),
              )
            : Math.max(1, Math.round(baseDamage))

        let dirX = Math.cos(facing)
        let dirY = Math.sin(facing)
        let travel = maxDistance
        let lockTarget: SandboxUnit | undefined

        if (model.isSingleTarget) {
          // 普攻 / 单体：追锁定目标（无锁则不空放）
          lockTarget =
            locked && factionMatchesRelation(locked.faction, relation)
              ? locked
              : primaryEnemy &&
                  factionMatchesRelation(primaryEnemy.faction, relation)
                ? primaryEnemy
                : undefined
          if (!lockTarget) continue
          const dx = lockTarget.x - liveCaster.x
          const dy = lockTarget.y - liveCaster.y
          const dist = Math.hypot(dx, dy) || 0.01
          dirX = dx / dist
          dirY = dy / dist
          travel = Math.min(dist, maxDistance)
        } else {
          // 方向 / 落点技：沿施法朝向飞满射程
          dirX = Math.cos(facing)
          dirY = Math.sin(facing)
          travel = maxDistance
        }

        const x1 = liveCaster.x + dirX * travel
        const y1 = liveCaster.y + dirY * travel
        const travelTime = travel / speed
        const impactAt = clip.Time + travelTime
        const progress = Math.min(
          1,
          Math.max(0, (t - clip.Time) / Math.max(travelTime, 0.01)),
        )
        const x = liveCaster.x + (x1 - liveCaster.x) * progress
        const y = liveCaster.y + (y1 - liveCaster.y) * progress
        const impacted = t >= impactAt

        projectiles.push({
          id,
          projectileId: spawn.ProjectileId,
          name,
          x0: liveCaster.x,
          y0: liveCaster.y,
          x1,
          y1,
          x,
          y,
          progress,
          bornAt: clip.Time,
          impactAt,
          width,
          impacted,
        })

        if (model.isSingleTarget && lockTarget) {
          if (t < impactAt) continue
          const key = `${id}->${lockTarget.id}`
          if (damagedByProjectile.has(key)) continue
          damagedByProjectile.add(key)
          lockTarget.hp = Math.max(0, lockTarget.hp - amount)
          pushFlash(
            flashes,
            lockTarget,
            amount,
            impactAt,
            'damage',
            hitLog,
            `子弹 · ${name}`,
          )
          continue
        }

        // 方向技：飞过单位的瞬间命中（不是飞到 MaxDistance 才结算）
        const halfW = width * 0.5 + 0.35
        const alongHits = units
          .filter((u) => {
            if (u.id === casterId) return false
            if (!factionMatchesRelation(u.faction, relation)) return false
            const toX = u.x - liveCaster.x
            const toY = u.y - liveCaster.y
            const along = toX * dirX + toY * dirY
            if (along < 0.05 || along > travel) return false
            const lat = Math.abs(toX * -dirY + toY * dirX)
            return lat <= halfW
          })
          .map((u) => ({
            unit: u,
            along:
              (u.x - liveCaster.x) * dirX + (u.y - liveCaster.y) * dirY,
          }))
          .sort((a, b) => a.along - b.along)

        let hitCount = 0
        for (const hit of alongHits) {
          const hitAt = clip.Time + hit.along / speed
          if (t < hitAt) continue
          if (hitCount >= maxTargets) {
            const key = `${id}->${hit.unit.id}:cap`
            if (damagedByProjectile.has(key)) continue
            damagedByProjectile.add(key)
            pushFlash(
              flashes,
              hit.unit,
              0,
              hitAt,
              'capped',
              hitLog,
              `子弹 · ${name}`,
            )
            continue
          }
          const key = `${id}->${hit.unit.id}`
          if (damagedByProjectile.has(key)) {
            hitCount += 1
            continue
          }
          damagedByProjectile.add(key)
          hitCount += 1
          hit.unit.hp = Math.max(0, hit.unit.hp - amount)
          pushFlash(
            flashes,
            hit.unit,
            amount,
            hitAt,
            'damage',
            hitLog,
            `子弹 · ${name}`,
          )
        }
      }
    }
  }

  const aimMode: SandboxFrame['aimMode'] = model.isSingleTarget
    ? 'lock'
    : model.allowedTargets === 0
      ? 'self'
      : model.allowedTargets === 2
        ? 'point'
        : 'direction'

  return {
    time: t,
    duration: model.duration,
    units,
    placement,
    casterId,
    facing,
    castRange: model.castRange,
    lockedTargetId: locked?.id ?? null,
    aimMode,
    activeShapes: activeShapes.filter((s) => t <= s.expiresAt && t >= s.bornAt - 1e-4),
    areas: areas.filter((a) => t <= a.expiresAt && t >= a.bornAt - 1e-4),
    buffs: buffs.filter((b) => t <= b.until),
    flashes: flashes.filter((f) => t - f.at >= 0 && t - f.at < 0.95),
    hitLog: hitLog
      .filter((h) => h.at <= t + 1e-4)
      .sort((a, b) => a.at - b.at || a.unitId.localeCompare(b.unitId)),
    lastKey,
    projectiles: projectiles.filter((p) => t >= p.bornAt && t <= p.impactAt + 0.18),
  }
}
