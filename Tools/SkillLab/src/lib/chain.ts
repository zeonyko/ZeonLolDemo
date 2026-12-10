import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import { SKILL_TYPE_LABELS, TARGET_TYPE_LABELS } from '../types/skill'

export interface ChainStep {
  id: string
  time: number
  end: number
  key: string
  label: string
  summary: string
  kind: 'phase' | 'hit' | 'motion' | 'window' | 'other'
  ref: ClipRef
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

function kindOf(clip: SkillClip): ChainStep['kind'] {
  if (clip.Track === 12 || clip.Key.startsWith('Commit')) return 'motion'
  if (clip.Track === 13 || clip.Track === 14) return 'window'
  if (clip.Hit || clip.Key === 'Hit') return 'hit'
  if (clip.Track === 10) return 'phase'
  return 'other'
}

function summarizeClip(clip: SkillClip): string {
  const bits: string[] = []
  if (clip.Motion?.Distance) bits.push(`位移 ${clip.Motion.Distance}`)
  if (clip.Hit?.ShapeHits?.length) bits.push(`形状×${clip.Hit.ShapeHits.length}`)
  if (clip.Hit?.ProjectileSpawns?.length) {
    bits.push(`弹道×${clip.Hit.ProjectileSpawns.length}`)
  }
  if (clip.Hit?.AreaSpawns?.length) bits.push(`区域×${clip.Hit.AreaSpawns.length}`)
  const buffs = [
    ...(clip.Hit?.CasterBuffs ?? []),
    ...((clip.Hit?.ShapeHits ?? []).flatMap((h) => h.Effect?.TargetBuffs ?? [])),
  ]
  if (buffs.length) bits.push(`Buff×${buffs.length}`)
  if (clip.Param) bits.push(clip.Param)
  return bits.join(' · ') || '—'
}

/** Logic 轨步骤链：用来展示技能怎么打出去 */
export function buildLogicChain(file: SkillConfigFile): ChainStep[] {
  return (file.Logic.Clips ?? [])
    .map((clip, index) => ({
      id: `L-${index}`,
      time: clip.Time,
      end: clip.Time + Math.max(clip.Duration || 0.05, 0.05),
      key: clip.Key,
      label: clip.Key || `Clip ${index}`,
      summary: summarizeClip(clip),
      kind: kindOf(clip),
      ref: { side: 'logic' as const, index },
    }))
    .sort((a, b) => a.time - b.time || a.ref.index - b.ref.index)
}

export function summarizeSkill(file: SkillConfigFile): SkillSummary {
  const clips = file.Logic.Clips ?? []
  let hitCount = 0
  let projectileCount = 0
  let areaCount = 0
  let hasMotion = false
  const buffIds = new Set<number>()

  for (const clip of clips) {
    if (clip.Motion?.Distance) hasMotion = true
    if (clip.Hit?.ShapeHits?.length) hitCount += clip.Hit.ShapeHits.length
    if (clip.Hit?.ProjectileSpawns?.length) {
      projectileCount += clip.Hit.ProjectileSpawns.length
    }
    if (clip.Hit?.AreaSpawns?.length) areaCount += clip.Hit.AreaSpawns.length
    for (const b of clip.Hit?.CasterBuffs ?? []) buffIds.add(b.BuffId)
    for (const shape of clip.Hit?.ShapeHits ?? []) {
      for (const b of shape.Effect?.TargetBuffs ?? []) buffIds.add(b.BuffId)
    }
  }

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

export function activeChainStep(
  steps: ChainStep[],
  time: number,
): ChainStep | null {
  if (steps.length === 0) return null
  let current: ChainStep | null = steps[0]
  for (const step of steps) {
    if (step.time <= time + 1e-4) current = step
  }
  return current
}
