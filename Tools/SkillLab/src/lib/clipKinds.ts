import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'

/** Clip 编辑形态：区间 / 瞬时 Marker / 参数化 */
export type ClipEditKind = 'interval' | 'marker' | 'parameterized'

export type ClipCategory =
  | 'phase'
  | 'hit'
  | 'movement'
  | 'state'
  | 'animation'
  | 'vfx'
  | 'audio'
  | 'camera'
  | 'hitstop'
  | 'other'

export function resolveClip(
  file: SkillConfigFile,
  ref: ClipRef,
): SkillClip | null {
  if (ref.side === 'logic') return file.Logic.Clips[ref.index] ?? null
  return file.Presentation?.Clips?.[ref.index] ?? null
}

export function categorizeClip(clip: SkillClip, side: ClipRef['side']): ClipCategory {
  if (side === 'presentation') {
    switch (clip.Track) {
      case 0:
        return 'animation'
      case 1:
        return 'audio'
      case 2:
        return 'vfx'
      case 3:
        return 'camera'
      case 4:
        return 'hitstop'
      default:
        return 'other'
    }
  }
  if (clip.Track === 12 || clip.Motion || clip.Key.startsWith('Commit')) {
    return 'movement'
  }
  if (clip.Track === 13 || clip.Track === 14) return 'state'
  if (clip.Hit || clip.Key === 'Hit') return 'hit'
  if (clip.Track === 10) return 'phase'
  return 'other'
}

export function clipEditKind(clip: SkillClip, side: ClipRef['side']): ClipEditKind {
  const cat = categorizeClip(clip, side)
  if (cat === 'hit' || cat === 'movement') return 'parameterized'
  // 很短的表现事件按 Marker 展示（仍保留 Duration 字段兼容 JSON）
  if (
    (cat === 'vfx' || cat === 'audio' || cat === 'camera') &&
    (clip.Duration ?? 0) <= 0.05
  ) {
    return 'marker'
  }
  return 'interval'
}

export function clipCategoryLabel(cat: ClipCategory): string {
  switch (cat) {
    case 'phase':
      return 'Phase · 阶段'
    case 'hit':
      return 'Hit · 判定'
    case 'movement':
      return 'Movement · 位移'
    case 'state':
      return 'State · 状态窗口'
    case 'animation':
      return 'Animation · 动画'
    case 'vfx':
      return 'VFX · 特效'
    case 'audio':
      return 'Audio · 音频'
    case 'camera':
      return 'Camera · 镜头'
    case 'hitstop':
      return 'HitStop · 顿帧'
    default:
      return 'Clip'
  }
}

export function clipEditKindLabel(kind: ClipEditKind): string {
  switch (kind) {
    case 'interval':
      return '区间 Clip'
    case 'marker':
      return '瞬时 Marker'
    case 'parameterized':
      return '参数化 Clip'
  }
}
