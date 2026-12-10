import { buffName } from '../data/buffs'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import {
  SHAPE_TYPE_LABELS,
  SKILL_TYPE_LABELS,
  TARGET_TYPE_LABELS,
} from '../types/skill'

/** 技能语义节点：策划能看懂的链路，而不是原始 Clip Key */
export type SemanticKind =
  | 'target'
  | 'cast'
  | 'motion'
  | 'collision'
  | 'projectile'
  | 'area'
  | 'effect'
  | 'window'
  | 'end'

export interface SemanticNode {
  id: string
  kind: SemanticKind
  title: string
  subtitle: string
  details: string[]
  time: number | null
  /** 关联到时间轴 Clip，便于点选跳转 */
  refs: ClipRef[]
}

export interface SkillSummary {
  resolveMode: string
  hitCount: number
  hasMotion: boolean
  projectileCount: number
  areaCount: number
  buffIds: number[]
  typeLabel: string
  targetLabel: string
}

const RELATION_LABEL: Record<number, string> = {
  0: '自身',
  1: '友军',
  2: '敌军',
}

function clipRef(index: number): ClipRef {
  return { side: 'logic', index }
}

function findClips(
  clips: SkillClip[],
  pred: (c: SkillClip, i: number) => boolean,
): Array<{ clip: SkillClip; index: number }> {
  const out: Array<{ clip: SkillClip; index: number }> = []
  clips.forEach((clip, index) => {
    if (pred(clip, index)) out.push({ clip, index })
  })
  return out
}

/** 从技能配置抽出语义链路：目标选择 → 施法 → … → 效果 */
export function buildSemanticChain(file: SkillConfigFile): SemanticNode[] {
  const logic = file.Logic
  const clips = logic.Clips ?? []
  const nodes: SemanticNode[] = []

  // 1. 目标选择（技能头，始终存在）
  nodes.push({
    id: 'target',
    kind: 'target',
    title: '目标选择',
    subtitle: TARGET_TYPE_LABELS[logic.AllowedTargets] ?? '未知',
    details: [
      `瞄准：${TARGET_TYPE_LABELS[logic.AllowedTargets] ?? logic.AllowedTargets}`,
      `射程：${logic.CastRange}`,
      logic.OrientToTargetOnCast ? '施法时朝向目标' : '不强制朝向',
      logic.IsAutoAttack ? '普攻锁定' : '技能瞄准',
    ],
    time: null,
    refs: [],
  })

  // 2. 施法（前摇 / 引导 / 蓄力）
  const castClips = findClips(
    clips,
    (c) =>
      c.Track === 10 &&
      ['Windup', 'ChannelStart', 'ChannelEnd', 'ChargeStart', 'ChargeRelease'].includes(
        c.Key,
      ),
  )
  const castDetails =
    castClips.length > 0
      ? castClips.map(
          (c) => `${c.clip.Key} @ ${c.clip.Time.toFixed(2)}s (${c.clip.Duration}s)`,
        )
      : ['无明显前摇 Clip（可能瞬发）']
  nodes.push({
    id: 'cast',
    kind: 'cast',
    title: '施法',
    subtitle: SKILL_TYPE_LABELS[logic.Type] ?? '施法',
    details: [
      `类型：${SKILL_TYPE_LABELS[logic.Type] ?? logic.Type}`,
      `冷却 ${logic.Cooldown}s · 蓝耗 ${logic.CostMana}`,
      ...castDetails,
    ],
    time: castClips[0]?.clip.Time ?? 0,
    refs: castClips.map((c) => clipRef(c.index)),
  })

  // 3. 位移
  const motionClips = findClips(
    clips,
    (c) => c.Track === 12 || !!c.Motion || c.Key.startsWith('Commit'),
  )
  if (motionClips.length > 0) {
    nodes.push({
      id: 'motion',
      kind: 'motion',
      title: '位移',
      subtitle: motionClips
        .map((c) => c.clip.Key || 'Motion')
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(' / '),
      details: motionClips.map((c) => {
        const m = c.clip.Motion
        return m
          ? `${c.clip.Key} @ ${c.clip.Time.toFixed(2)}s · 距离 ${m.Distance} · 类型 ${m.MotionType}`
          : `${c.clip.Key} @ ${c.clip.Time.toFixed(2)}s`
      }),
      time: motionClips[0].clip.Time,
      refs: motionClips.map((c) => clipRef(c.index)),
    })
  }

  // 收集 Hit 类 Clip
  const hitClips = findClips(
    clips,
    (c) => !!c.Hit || c.Key === 'Hit',
  )

  // 4. 碰撞（形状判定）
  const shapeEntries: string[] = []
  const shapeRefs: ClipRef[] = []
  let shapeTime: number | null = null
  for (const { clip, index } of hitClips) {
    for (const shape of clip.Hit?.ShapeHits ?? []) {
      if (shapeTime == null) shapeTime = clip.Time
      shapeRefs.push(clipRef(index))
      const rel = RELATION_LABEL[shape.Anchor?.Relation ?? 2] ?? '目标'
      const st = SHAPE_TYPE_LABELS[shape.Shape?.ShapeType ?? 0] ?? '形状'
      shapeEntries.push(
        `${shape.Name || '判定'} · ${st} · ${rel} · 最多 ${shape.Anchor?.MaxTargetCount ?? 1} · @ ${clip.Time.toFixed(2)}s`,
      )
    }
  }
  if (shapeEntries.length > 0) {
    nodes.push({
      id: 'collision',
      kind: 'collision',
      title: '碰撞',
      subtitle: `${shapeEntries.length} 个判定体`,
      details: shapeEntries,
      time: shapeTime,
      refs: uniqueRefs(shapeRefs),
    })
  }

  // 5. 子弹
  const projEntries: string[] = []
  const projRefs: ClipRef[] = []
  let projTime: number | null = null
  for (const { clip, index } of hitClips) {
    for (const p of clip.Hit?.ProjectileSpawns ?? []) {
      if (projTime == null) projTime = clip.Time
      projRefs.push(clipRef(index))
      projEntries.push(
        `弹道 #${p.ProjectileId} @ ${clip.Time.toFixed(2)}s`,
      )
    }
  }
  if (projEntries.length > 0) {
    nodes.push({
      id: 'projectile',
      kind: 'projectile',
      title: '子弹',
      subtitle: `${projEntries.length} 条`,
      details: projEntries,
      time: projTime,
      refs: uniqueRefs(projRefs),
    })
  }

  // 6. 区域
  const areaEntries: string[] = []
  const areaRefs: ClipRef[] = []
  let areaTime: number | null = null
  for (const { clip, index } of hitClips) {
    for (const a of clip.Hit?.AreaSpawns ?? []) {
      if (areaTime == null) areaTime = clip.Time
      areaRefs.push(clipRef(index))
      areaEntries.push(
        `${a.Name || '区域'} · ${a.Duration}s / tick ${a.TickInterval}s @ ${clip.Time.toFixed(2)}s`,
      )
    }
  }
  if (areaEntries.length > 0) {
    nodes.push({
      id: 'area',
      kind: 'area',
      title: '区域',
      subtitle: `${areaEntries.length} 个`,
      details: areaEntries,
      time: areaTime,
      refs: uniqueRefs(areaRefs),
    })
  }

  // 7. 效果（伤害 / Buff / 击退 / 治疗）
  const effectDetails: string[] = []
  const effectRefs: ClipRef[] = []
  let effectTime: number | null = null
  if (logic.Damage) effectDetails.push(`技能基础伤害 ${logic.Damage}`)
  for (const { clip, index } of hitClips) {
    if (effectTime == null && clip.Hit) effectTime = clip.Time
    if (clip.Hit?.Heal && clip.Hit.Heal > 0) {
      effectRefs.push(clipRef(index))
      effectDetails.push(`治疗 ${clip.Hit.Heal} @ ${clip.Time.toFixed(2)}s`)
    }
    for (const b of clip.Hit?.CasterBuffs ?? []) {
      effectRefs.push(clipRef(index))
      effectDetails.push(
        `自身 ${buffName(b.BuffId)}(${b.BuffId}) ${b.OverrideDuration || '默认'}s`,
      )
    }
    for (const shape of clip.Hit?.ShapeHits ?? []) {
      const dmg = shape.Effect?.Damage
      if (dmg) {
        effectRefs.push(clipRef(index))
        const base = dmg.BaseDamage > 0 ? dmg.BaseDamage : logic.Damage
        effectDetails.push(
          `${shape.Name || '命中'} 伤害 ${base}×${dmg.Coefficient} @ ${clip.Time.toFixed(2)}s`,
        )
      }
      if (shape.Effect?.KnockbackDistance) {
        effectRefs.push(clipRef(index))
        effectDetails.push(`击退 ${shape.Effect.KnockbackDistance}`)
      }
      for (const b of shape.Effect?.TargetBuffs ?? []) {
        effectRefs.push(clipRef(index))
        effectDetails.push(
          `目标 ${buffName(b.BuffId)}(${b.BuffId}) ${b.OverrideDuration || '默认'}s`,
        )
      }
    }
  }
  nodes.push({
    id: 'effect',
    kind: 'effect',
    title: '效果',
    subtitle:
      effectDetails.length > 1
        ? `${effectDetails.length - (logic.Damage ? 1 : 0)} 项结算`
        : logic.Damage
          ? `基础伤 ${logic.Damage}`
          : '无额外效果',
    details: effectDetails.length ? effectDetails : ['无伤害 / Buff / 击退配置'],
    time: effectTime,
    refs: uniqueRefs(effectRefs),
  })

  // 8. 输入窗口
  const windowClips = findClips(
    clips,
    (c) => c.Track === 13 || c.Track === 14 || c.Key === 'AllowCancel' || c.Key === 'AcceptInput',
  )
  if (windowClips.length > 0) {
    nodes.push({
      id: 'window',
      kind: 'window',
      title: '窗口',
      subtitle: windowClips.map((c) => c.clip.Key).join(' / '),
      details: windowClips.map(
        (c) => `${c.clip.Key} @ ${c.clip.Time.toFixed(2)}s · ${c.clip.Duration}s`,
      ),
      time: windowClips[0].clip.Time,
      refs: windowClips.map((c) => clipRef(c.index)),
    })
  }

  // 9. 收招 / 结束
  const endClips = findClips(
    clips,
    (c) => c.Track === 10 && (c.Key === 'Recovery' || c.Key === 'End'),
  )
  if (endClips.length > 0) {
    nodes.push({
      id: 'end',
      kind: 'end',
      title: '收招',
      subtitle: endClips.map((c) => c.clip.Key).join(' → '),
      details: endClips.map(
        (c) => `${c.clip.Key} @ ${c.clip.Time.toFixed(2)}s`,
      ),
      time: endClips[0].clip.Time,
      refs: endClips.map((c) => clipRef(c.index)),
    })
  }

  return nodes
}

function uniqueRefs(refs: ClipRef[]): ClipRef[] {
  const seen = new Set<string>()
  const out: ClipRef[] = []
  for (const r of refs) {
    const k = `${r.side}:${r.index}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(r)
  }
  return out
}

export function summarizeSkill(file: SkillConfigFile): SkillSummary {
  const nodes = buildSemanticChain(file)
  const buffIds = new Set<number>()
  for (const clip of file.Logic.Clips ?? []) {
    for (const b of clip.Hit?.CasterBuffs ?? []) buffIds.add(b.BuffId)
    for (const shape of clip.Hit?.ShapeHits ?? []) {
      for (const b of shape.Effect?.TargetBuffs ?? []) buffIds.add(b.BuffId)
    }
  }
  const hasMotion = nodes.some((n) => n.kind === 'motion')
  const hitCount = nodes.find((n) => n.kind === 'collision')?.details.length ?? 0
  const projectileCount =
    nodes.find((n) => n.kind === 'projectile')?.details.length ?? 0
  const areaCount = nodes.find((n) => n.kind === 'area')?.details.length ?? 0

  let resolveMode = '未判定'
  if (hasMotion) resolveMode = '位移'
  else if (projectileCount > 0) resolveMode = '弹道'
  else if (hitCount > 0) resolveMode = '近战形状'
  else resolveMode = '无直接命中'

  return {
    resolveMode,
    hitCount,
    hasMotion,
    projectileCount,
    areaCount,
    buffIds: [...buffIds],
    typeLabel: SKILL_TYPE_LABELS[file.Logic.Type] ?? String(file.Logic.Type),
    targetLabel:
      TARGET_TYPE_LABELS[file.Logic.AllowedTargets] ??
      String(file.Logic.AllowedTargets),
  }
}

export function activeSemanticNode(
  nodes: SemanticNode[],
  time: number,
): SemanticNode | null {
  const timed = nodes.filter((n) => n.time != null)
  if (timed.length === 0) return nodes[0] ?? null
  let current = timed[0]
  for (const n of timed) {
    if ((n.time ?? 0) <= time + 1e-4) current = n
  }
  return current
}

/** @deprecated 兼容旧名 */
export type ChainStep = SemanticNode
export const buildLogicChain = buildSemanticChain
export const activeChainStep = activeSemanticNode
