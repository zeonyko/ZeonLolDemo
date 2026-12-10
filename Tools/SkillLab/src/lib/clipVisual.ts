import type { ClipRef, SkillClip } from '../types/skill'
import { TRACK_META } from '../types/skill'

/** 阶段轨上按 Key / Hit 区分颜色 */
export function clipBlockColor(
  clip: SkillClip,
  side: ClipRef['side'],
): string {
  const trackColor = TRACK_META[clip.Track]?.color ?? '#3dd6c6'

  if (side === 'logic' && clip.Track === 10) {
    if (clip.Hit || clip.Key === 'Hit') return '#f0a66e' // 判定
    switch (clip.Key) {
      case 'Windup':
        return '#5ad1e8' // 前摇
      case 'Recovery':
        return '#8fd14f' // 后摇
      case 'End':
        return '#8b98ab' // 结束
      case 'ChannelStart':
      case 'ChannelEnd':
        return '#6ea8fe' // 引导
      case 'ChargeStart':
      case 'ChargeRelease':
        return '#9b8cff' // 蓄力
      default:
        return '#3dd6c6'
    }
  }

  if (side === 'logic' && (clip.Track === 12 || clip.Motion)) return '#ff7a90'
  if (clip.Track === 13) return '#8fd14f'
  if (clip.Track === 14) return '#5ad1e8'
  return trackColor
}

export function clipKindHint(clip: SkillClip, side: ClipRef['side']): string {
  if (side === 'logic' && clip.Track === 10) {
    if (clip.Hit || clip.Key === 'Hit') return '判定'
    if (clip.Key === 'Windup') return '前摇'
    if (clip.Key === 'Recovery') return '后摇'
    if (clip.Key === 'End') return '结束'
  }
  return TRACK_META[clip.Track]?.label ?? `T${clip.Track}`
}

export interface ClipTemplate {
  id: string
  label: string
  side: 'logic' | 'presentation'
  clip: Omit<SkillClip, 'Time'> & { Time?: number }
}

export const CLIP_TEMPLATES: ClipTemplate[] = [
  {
    id: 'windup',
    label: '前摇 Windup',
    side: 'logic',
    clip: { Duration: 0.2, Track: 10, Key: 'Windup', Param: '' },
  },
  {
    id: 'hit',
    label: '判定 Hit',
    side: 'logic',
    clip: {
      Duration: 0.05,
      Track: 10,
      Key: 'Hit',
      Param: '',
      Hit: {
        AttackType: '',
        CasterFeedbackType: '',
        ShapeHits: [
          {
            Name: '新判定',
            Anchor: {
              SelectorType: 0,
              Relation: 2,
              SearchRadius: 0,
              MaxTargetCount: 1,
              PositionOffsetX: 0,
              PositionOffsetY: 0,
              PositionOffsetZ: 0,
              RotationOffsetX: 0,
              RotationOffsetY: 0,
              RotationOffsetZ: 0,
            },
            Shape: {
              ShapeType: 0,
              SizeX: 2,
              SizeY: 1.5,
              SizeZ: 0,
              OffsetX: 0,
              OffsetY: 0,
              OffsetZ: 0.5,
            },
            Effect: {
              Damage: { BaseDamage: 0, Coefficient: 1, DamageType: 0 },
              TargetBuffs: [],
              KnockbackDistance: 0,
            },
          },
        ],
        ProjectileSpawns: [],
        AreaSpawns: [],
        CasterBuffs: [],
        Heal: 0,
      },
    },
  },
  {
    id: 'recovery',
    label: '后摇 Recovery',
    side: 'logic',
    clip: { Duration: 0.25, Track: 10, Key: 'Recovery', Param: '' },
  },
  {
    id: 'end',
    label: '结束 End',
    side: 'logic',
    clip: { Duration: 0.05, Track: 10, Key: 'End', Param: '' },
  },
  {
    id: 'motion',
    label: '位移 CommitBlink',
    side: 'logic',
    clip: {
      Duration: 0.05,
      Track: 12,
      Key: 'CommitBlink',
      Param: '',
      Motion: {
        MotionType: 1,
        Distance: 2,
        TargetType: 1,
        CollisionPolicy: 0,
      },
    },
  },
  {
    id: 'cancel',
    label: '可取消 AllowCancel',
    side: 'logic',
    clip: { Duration: 0.3, Track: 13, Key: 'AllowCancel', Param: '' },
  },
  {
    id: 'input',
    label: '可接招 AcceptInput',
    side: 'logic',
    clip: { Duration: 0.2, Track: 14, Key: 'AcceptInput', Param: '' },
  },
  {
    id: 'anim',
    label: '动画 Play',
    side: 'presentation',
    clip: { Duration: 0.5, Track: 0, Key: 'Play', Param: 'Anim_New' },
  },
  {
    id: 'vfx',
    label: '特效 Play',
    side: 'presentation',
    clip: { Duration: 0.3, Track: 2, Key: 'Play', Param: 'Vfx_New' },
  },
  {
    id: 'sfx',
    label: '音频 Play',
    side: 'presentation',
    clip: { Duration: 0.2, Track: 1, Key: 'Play', Param: 'Sfx_New' },
  },
  {
    id: 'cam',
    label: '镜头 Play',
    side: 'presentation',
    clip: { Duration: 0.2, Track: 3, Key: 'Play', Param: 'Cam_New' },
  },
]

/** 编辑器默认展示的轨道（扁平，无分组标题） */
export const DEFAULT_VISIBLE_TRACKS = [10, 12, 13, 14, 0, 2, 1, 3, 4] as const

export const ADDABLE_TRACKS: Array<{
  id: number
  label: string
  side: 'logic' | 'presentation'
}> = [
  { id: 10, label: '阶段', side: 'logic' },
  { id: 12, label: '位移', side: 'logic' },
  { id: 13, label: '可取消', side: 'logic' },
  { id: 14, label: '可接招', side: 'logic' },
  { id: 0, label: '动画', side: 'presentation' },
  { id: 2, label: '特效', side: 'presentation' },
  { id: 1, label: '音频', side: 'presentation' },
  { id: 3, label: '镜头', side: 'presentation' },
  { id: 4, label: '顿帧', side: 'presentation' },
]
