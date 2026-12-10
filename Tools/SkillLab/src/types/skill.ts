/** Mirrors Shared/Data/Skills JSON shape used by Config/Skills/Skill_{id}.json */

export type SkillType = 0 | 1 | 2 | 3
export type TargetType = 0 | 1 | 2 | 3
export type HitShapeType = 0 | 1 | 2
export type MotionType = 0 | 1 | 2 | 3

export interface TargetSelectorData {
  SelectorType: number
  Relation: number
  SearchRadius: number
  MaxTargetCount: number
  PositionOffsetX: number
  PositionOffsetY: number
  PositionOffsetZ: number
  RotationOffsetX: number
  RotationOffsetY: number
  RotationOffsetZ: number
}

export interface SkillShapePayload {
  ShapeType: HitShapeType | number
  SizeX: number
  SizeY: number
  SizeZ: number
  OffsetX: number
  OffsetY: number
  OffsetZ: number
}

export interface DamagePayload {
  BaseDamage: number
  Coefficient: number
  DamageType: number
}

export interface BuffApplySpec {
  BuffId: number
  Chance: number
  Relation: number
  RequireStatusFlags: number
  OverrideDuration: number
}

export interface HitEffectPayload {
  Damage?: DamagePayload
  TargetBuffs?: BuffApplySpec[]
  KnockbackDistance?: number
}

export interface HitFeedbackSignal {
  AttackType?: string
  CasterFeedbackType?: string
}

export interface SkillShapeHitPayload {
  Name?: string
  Anchor: TargetSelectorData
  Shape: SkillShapePayload
  Effect?: HitEffectPayload
  Feedback?: HitFeedbackSignal
}

export interface SkillProjectilePayload {
  ProjectileId: number
  Anchor?: TargetSelectorData
  AngleOffsetX?: number
  AngleOffsetY?: number
  AngleOffsetZ?: number
}

export interface SkillAreaPayload {
  Name?: string
  Anchor?: TargetSelectorData
  Duration: number
  TickInterval: number
  ReplaceSame?: boolean
  Shape?: SkillShapePayload
  TickEffect?: HitEffectPayload
  TickFeedback?: HitFeedbackSignal
}

export interface SkillHitPayload {
  AttackType?: string
  CasterFeedbackType?: string
  ShapeHits?: SkillShapeHitPayload[]
  ProjectileSpawns?: SkillProjectilePayload[]
  AreaSpawns?: SkillAreaPayload[]
  CasterBuffs?: BuffApplySpec[]
  Heal?: number
}

export interface SkillMotionPayload {
  MotionType: MotionType | number
  Distance: number
  TargetType: number
  CollisionPolicy: number
}

export interface SkillClip {
  Time: number
  Duration: number
  Track: number
  Key: string
  Param: string
  Hit?: SkillHitPayload | null
  Motion?: SkillMotionPayload | null
}

export interface SkillLogicConfig {
  SkillId: number
  Name: string
  Type: SkillType | number
  AllowedTargets: TargetType | number
  CastRange: number
  Cooldown: number
  CostMana: number
  CanCastInStun: boolean
  OrientToTargetOnCast: boolean
  Damage: number
  IsAutoAttack?: boolean
  Clips: SkillClip[]
}

export interface SkillPresentationConfig {
  SkillId: number
  Clips: SkillClip[]
  CastVfxModule?: string
  HitImpactModule?: string
  DefaultAnimKey?: string
  SuppressCastBurst?: boolean
}

export interface SkillConfigFile {
  Logic: SkillLogicConfig
  Presentation: SkillPresentationConfig
}

export const TRACK_META: Record<
  number,
  { id: number; label: string; side: 'logic' | 'presentation'; color: string }
> = {
  0: { id: 0, label: '动画', side: 'presentation', color: '#6ea8fe' },
  1: { id: 1, label: '音频', side: 'presentation', color: '#9b8cff' },
  2: { id: 2, label: '特效', side: 'presentation', color: '#f0a66e' },
  3: { id: 3, label: '镜头', side: 'presentation', color: '#7dd3c0' },
  4: { id: 4, label: '顿帧', side: 'presentation', color: '#c9a227' },
  10: { id: 10, label: '阶段', side: 'logic', color: '#3dd6c6' },
  12: { id: 12, label: '位移', side: 'logic', color: '#ff7a90' },
  13: { id: 13, label: '可取消', side: 'logic', color: '#8fd14f' },
  14: { id: 14, label: '可接招', side: 'logic', color: '#5ad1e8' },
}

export const LOGIC_TRACKS = [10, 12, 13, 14]
export const PRESENTATION_TRACKS = [0, 1, 2, 3, 4]

export const SKILL_TYPE_LABELS: Record<number, string> = {
  0: '瞬发',
  1: '引导',
  2: '蓄力',
  3: '被动',
}

export const TARGET_TYPE_LABELS: Record<number, string> = {
  0: '自身',
  1: '单体',
  2: '落点',
  3: '方向',
}

export const SHAPE_TYPE_LABELS: Record<number, string> = {
  0: '盒子',
  1: '球形',
  2: '扇形',
}

export function clipEnd(clip: SkillClip): number {
  return clip.Time + Math.max(clip.Duration || 0.05, 0.05)
}

export function skillDuration(file: SkillConfigFile): number {
  const clips = [...(file.Logic?.Clips ?? []), ...(file.Presentation?.Clips ?? [])]
  if (clips.length === 0) return 1
  return Math.max(1, ...clips.map(clipEnd))
}

export function cloneSkill(file: SkillConfigFile): SkillConfigFile {
  return structuredClone(file)
}

export type ClipRef = { side: 'logic' | 'presentation'; index: number }
