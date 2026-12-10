import type { SkillClip, SkillConfigFile, SkillShapeHitPayload } from '../types/skill'
import { clipEnd, skillDuration } from '../types/skill'

export interface SimEvent {
  id: string
  time: number
  kind: 'phase' | 'hit' | 'motion' | 'window' | 'presentation' | 'complete'
  label: string
  detail: string
  track: number
  clipIndex: number
  side: 'logic' | 'presentation'
}

export interface ActiveShape {
  hit: SkillShapeHitPayload
  bornAt: number
  expiresAt: number
}

export interface SimFrame {
  time: number
  duration: number
  casterX: number
  casterY: number
  targetX: number
  targetY: number
  facing: number
  activeShapes: ActiveShape[]
  motionProgress: number
  lastKey: string
  firedEventIds: Set<string>
}

export interface PlaybackModel {
  duration: number
  events: SimEvent[]
  logicClips: Array<SkillClip & { index: number }>
  presentationClips: Array<SkillClip & { index: number }>
  castRange: number
  baseDamage: number
  name: string
  skillId: number
}

const WORLD = {
  casterStart: { x: 0, y: 0 },
  target: { x: 3.2, y: 0 },
}

function eventKind(clip: SkillClip): SimEvent['kind'] {
  if (clip.Track === 12 || clip.Key.startsWith('Commit')) return 'motion'
  if (clip.Track === 13 || clip.Track === 14) return 'window'
  if (clip.Hit || clip.Key === 'Hit') return 'hit'
  if (clip.Track <= 4) return 'presentation'
  return 'phase'
}

function eventLabel(clip: SkillClip): string {
  if (clip.Key) return clip.Key
  return `Track ${clip.Track}`
}

function eventDetail(clip: SkillClip): string {
  const parts: string[] = []
  if (clip.Param) parts.push(clip.Param)
  if (clip.Motion?.Distance) parts.push(`位移 ${clip.Motion.Distance.toFixed(2)}`)
  if (clip.Hit?.ShapeHits?.length) {
    parts.push(`形状×${clip.Hit.ShapeHits.length}`)
  }
  if (clip.Hit?.ProjectileSpawns?.length) {
    parts.push(`弹道×${clip.Hit.ProjectileSpawns.length}`)
  }
  if (clip.Hit?.AreaSpawns?.length) {
    parts.push(`区域×${clip.Hit.AreaSpawns.length}`)
  }
  return parts.join(' · ') || '—'
}

export function buildPlayback(file: SkillConfigFile): PlaybackModel {
  const logicClips = (file.Logic.Clips ?? []).map((c, index) => ({ ...c, index }))
  const presentationClips = (file.Presentation?.Clips ?? []).map((c, index) => ({
    ...c,
    index,
  }))

  const events: SimEvent[] = []
  for (const clip of logicClips) {
    events.push({
      id: `L-${clip.index}-${clip.Key}-${clip.Time}`,
      time: clip.Time,
      kind: eventKind(clip),
      label: eventLabel(clip),
      detail: eventDetail(clip),
      track: clip.Track,
      clipIndex: clip.index,
      side: 'logic',
    })
  }
  for (const clip of presentationClips) {
    events.push({
      id: `P-${clip.index}-${clip.Key}-${clip.Time}`,
      time: clip.Time,
      kind: 'presentation',
      label: eventLabel(clip),
      detail: eventDetail(clip),
      track: clip.Track,
      clipIndex: clip.index,
      side: 'presentation',
    })
  }

  const duration = skillDuration(file)
  events.push({
    id: 'complete',
    time: duration,
    kind: 'complete',
    label: 'Complete',
    detail: '技能时间轴结束',
    track: -1,
    clipIndex: -1,
    side: 'logic',
  })

  events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))

  return {
    duration,
    events,
    logicClips,
    presentationClips,
    castRange: file.Logic.CastRange ?? 0,
    baseDamage: file.Logic.Damage ?? 0,
    name: file.Logic.Name,
    skillId: file.Logic.SkillId,
  }
}

export function createInitialFrame(model: PlaybackModel): SimFrame {
  return {
    time: 0,
    duration: model.duration,
    casterX: WORLD.casterStart.x,
    casterY: WORLD.casterStart.y,
    targetX: WORLD.target.x,
    targetY: WORLD.target.y,
    facing: 0,
    activeShapes: [],
    motionProgress: 0,
    lastKey: '',
    firedEventIds: new Set(),
  }
}

function applyMotion(
  frame: SimFrame,
  clip: SkillClip,
  model: PlaybackModel,
): void {
  const distance = clip.Motion?.Distance ?? 0
  if (distance <= 0) return
  const dx = frame.targetX - WORLD.casterStart.x
  const dy = frame.targetY - WORLD.casterStart.y
  const len = Math.hypot(dx, dy) || 1
  const nx = dx / len
  const ny = dy / len
  const travel = Math.min(distance, model.castRange || distance)
  frame.casterX = WORLD.casterStart.x + nx * travel
  frame.casterY = WORLD.casterStart.y + ny * travel
  frame.motionProgress = travel
  frame.facing = Math.atan2(ny, nx)
}

export function sampleFrame(model: PlaybackModel, time: number): SimFrame {
  const t = Math.max(0, Math.min(time, model.duration))
  const frame = createInitialFrame(model)
  frame.time = t

  for (const clip of model.logicClips) {
    if (clip.Time > t) continue
    frame.lastKey = clip.Key
    if (clip.Track === 12 || clip.Motion) {
      applyMotion(frame, clip, model)
    }
    if (clip.Hit?.ShapeHits?.length) {
      for (const hit of clip.Hit.ShapeHits) {
        frame.activeShapes.push({
          hit,
          bornAt: clip.Time,
          expiresAt: clipEnd(clip) + 0.25,
        })
      }
    }
  }

  frame.activeShapes = frame.activeShapes.filter((s) => t <= s.expiresAt)
  for (const ev of model.events) {
    if (ev.time <= t + 1e-4) frame.firedEventIds.add(ev.id)
  }
  return frame
}

export function eventsUpTo(model: PlaybackModel, time: number): SimEvent[] {
  return model.events.filter((e) => e.time <= time + 1e-4)
}
