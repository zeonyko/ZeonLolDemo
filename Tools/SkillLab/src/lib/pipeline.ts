import { projectileCatalog } from '../data/projectiles'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import {
  defaultAnchor,
  defaultShapeHit,
  ensureHitClipIndex,
  listAreaSpawns,
  listProjectileSpawns,
  listShapeHits,
} from './skillMutations'

/** 技能效果图上的节点种类 */
export type FlowNodeKind =
  | 'target'
  | 'cast'
  | 'judgment'
  | 'projectile'
  | 'motion'
  | 'area'
  | 'window'
  | 'presentation'

export interface FlowNode {
  id: string
  kind: FlowNodeKind
  title: string
  /** 关联逻辑/表现轨 Clip，便于点选同步时间轴 */
  clipRef?: ClipRef
  clipIndex?: number
  shapeIndex?: number
  spawnIndex?: number
  areaIndex?: number
  time?: number
  /** 表现轨 Track 0–4 */
  presentationTrack?: number
}

export interface FlowEdge {
  id: string
  from: string
  to: string
}

export type AddableFlowKind =
  | 'judgment'
  | 'projectile'
  | 'motion'
  | 'area'
  | 'window'
  | 'presentation'

export const ADDABLE_FLOW: Array<{ kind: AddableFlowKind; title: string }> = [
  { kind: 'judgment', title: '判定节点' },
  { kind: 'projectile', title: '投射物' },
  { kind: 'motion', title: '位移' },
  { kind: 'area', title: '区域' },
  { kind: 'window', title: '窗口收招' },
  { kind: 'presentation', title: '表现节点' },
]

const PRESENTATION_TRACK_TITLE: Record<number, string> = {
  0: '动画',
  1: '音频',
  2: '特效',
  3: '镜头',
  4: '顿帧',
}

export function presentationTrackTitle(track: number): string {
  return PRESENTATION_TRACK_TITLE[track] ?? `表现 T${track}`
}

function chainEdges(fromId: string, nodes: FlowNode[], prefix: string): FlowEdge[] {
  if (!nodes.length) return []
  const edges: FlowEdge[] = [
    { id: `${prefix}-from`, from: fromId, to: nodes[0].id },
  ]
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({
      id: `${prefix}-${nodes[i].id}-${nodes[i + 1].id}`,
      from: nodes[i].id,
      to: nodes[i + 1].id,
    })
  }
  return edges
}

/** 从技能数据展开为可连线的效果节点（逻辑 + 表现） */
export function buildFlowGraph(file: SkillConfigFile): {
  nodes: FlowNode[]
  edges: FlowEdge[]
} {
  const nodes: FlowNode[] = [
    { id: 'target', kind: 'target', title: '目标选择' },
    { id: 'cast', kind: 'cast', title: '施放规则' },
  ]

  const logicNodes: FlowNode[] = []

  listShapeHits(file).forEach((row, i) => {
    logicNodes.push({
      id: `judgment:${row.clipIndex}:${row.shapeIndex}`,
      kind: 'judgment',
      title: row.shape.Name?.trim() || `判定节点 ${i + 1}`,
      clipRef: { side: 'logic', index: row.clipIndex },
      clipIndex: row.clipIndex,
      shapeIndex: row.shapeIndex,
      time: row.time,
    })
  })

  listProjectileSpawns(file).forEach((row, i) => {
    logicNodes.push({
      id: `projectile:${row.clipIndex}:${row.spawnIndex}`,
      kind: 'projectile',
      title: `投射物 ${i + 1}`,
      clipRef: { side: 'logic', index: row.clipIndex },
      clipIndex: row.clipIndex,
      spawnIndex: row.spawnIndex,
      time: row.time,
    })
  })

  listAreaSpawns(file).forEach((row, i) => {
    logicNodes.push({
      id: `area:${row.clipIndex}:${row.areaIndex}`,
      kind: 'area',
      title: row.area.Name?.trim() || `区域 ${i + 1}`,
      clipRef: { side: 'logic', index: row.clipIndex },
      clipIndex: row.clipIndex,
      areaIndex: row.areaIndex,
      time: row.time,
    })
  })

  ;(file.Logic.Clips ?? []).forEach((clip, index) => {
    if (clip.Track === 12 || clip.Motion || clip.Key.startsWith('Commit')) {
      logicNodes.push({
        id: `motion:${index}`,
        kind: 'motion',
        title: clip.Key || '位移',
        clipRef: { side: 'logic', index },
        clipIndex: index,
        time: clip.Time,
      })
    }
  })

  const hasWindow = (file.Logic.Clips ?? []).some(
    (c) =>
      c.Track === 13 ||
      c.Track === 14 ||
      c.Key === 'AllowCancel' ||
      c.Key === 'AcceptInput' ||
      c.Key === 'Recovery' ||
      c.Key === 'End',
  )
  if (hasWindow) {
    const first = (file.Logic.Clips ?? []).findIndex(
      (c) =>
        c.Track === 13 ||
        c.Track === 14 ||
        c.Key === 'AllowCancel' ||
        c.Key === 'AcceptInput' ||
        c.Key === 'Recovery' ||
        c.Key === 'End',
    )
    logicNodes.push({
      id: 'window',
      kind: 'window',
      title: '窗口收招',
      clipRef: first >= 0 ? { side: 'logic', index: first } : undefined,
      clipIndex: first >= 0 ? first : undefined,
      time: first >= 0 ? file.Logic.Clips[first].Time : undefined,
    })
  }

  logicNodes.sort((a, b) => (a.time ?? 0) - (b.time ?? 0))

  const presentationNodes: FlowNode[] = (file.Presentation?.Clips ?? []).map(
    (clip, index) => {
      const trackLabel = presentationTrackTitle(clip.Track)
      const label = clip.Param?.trim() || clip.Key || trackLabel
      return {
        id: `presentation:${index}`,
        kind: 'presentation' as const,
        title: label,
        clipRef: { side: 'presentation' as const, index },
        clipIndex: index,
        time: clip.Time,
        presentationTrack: clip.Track,
      }
    },
  )
  presentationNodes.sort((a, b) => (a.time ?? 0) - (b.time ?? 0))

  nodes.push(...logicNodes, ...presentationNodes)

  const edges: FlowEdge[] = [
    { id: 'e-target-cast', from: 'target', to: 'cast' },
    ...chainEdges('cast', logicNodes, 'e-logic'),
    ...chainEdges('cast', presentationNodes, 'e-pres'),
  ]

  return { nodes, edges }
}

export function addFlowNode(
  file: SkillConfigFile,
  kind: AddableFlowKind,
): SkillConfigFile {
  if (kind === 'presentation') {
    const existing = [...(file.Presentation?.Clips ?? [])]
    const t = nextTime([
      ...(file.Logic.Clips ?? []),
      ...existing,
    ])
    existing.push({
      Time: t,
      Duration: 0.25,
      Track: 2,
      Key: 'Play',
      Param: 'Vfx_New',
    })
    return {
      ...file,
      Presentation: {
        SkillId: file.Presentation?.SkillId ?? file.Logic.SkillId,
        Clips: existing,
        CastVfxModule: file.Presentation?.CastVfxModule,
        HitImpactModule: file.Presentation?.HitImpactModule,
        DefaultAnimKey: file.Presentation?.DefaultAnimKey,
        SuppressCastBurst: file.Presentation?.SuppressCastBurst,
      },
    }
  }

  const logic = { ...file.Logic, Clips: [...(file.Logic.Clips ?? [])] }

  if (kind === 'motion') {
    const t = nextTime(logic.Clips)
    logic.Clips.push({
      Time: t,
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
    })
    return { ...file, Logic: logic }
  }

  if (kind === 'window') {
    const t = nextTime(logic.Clips)
    logic.Clips.push(
      {
        Time: t,
        Duration: 0.3,
        Track: 13,
        Key: 'AllowCancel',
        Param: '',
      },
      {
        Time: Number((t + 0.15).toFixed(2)),
        Duration: 0.05,
        Track: 10,
        Key: 'End',
        Param: '',
      },
    )
    return { ...file, Logic: logic }
  }

  const { clips, index } = ensureHitClipIndex({ ...file, Logic: logic })
  logic.Clips = clips

  if (kind === 'judgment') {
    logic.Clips = logic.Clips.map((c, i) => {
      if (i !== index) return c
      return {
        ...c,
        Hit: {
          AttackType: c.Hit?.AttackType ?? '',
          CasterFeedbackType: c.Hit?.CasterFeedbackType ?? '',
          ShapeHits: [...(c.Hit?.ShapeHits ?? []), defaultShapeHit()],
          ProjectileSpawns: [...(c.Hit?.ProjectileSpawns ?? [])],
          AreaSpawns: [...(c.Hit?.AreaSpawns ?? [])],
          CasterBuffs: [...(c.Hit?.CasterBuffs ?? [])],
          Heal: c.Hit?.Heal ?? 0,
        },
      }
    })
  }

  if (kind === 'projectile') {
    const pid = projectileCatalog[0]?.id ?? 2105
    logic.Clips = logic.Clips.map((c, i) => {
      if (i !== index) return c
      return {
        ...c,
        Hit: {
          AttackType: c.Hit?.AttackType ?? '',
          CasterFeedbackType: c.Hit?.CasterFeedbackType ?? '',
          ShapeHits: [...(c.Hit?.ShapeHits ?? [])],
          ProjectileSpawns: [
            ...(c.Hit?.ProjectileSpawns ?? []),
            {
              ProjectileId: pid,
              Anchor: defaultAnchor(),
              AngleOffsetX: 0,
              AngleOffsetY: 0,
              AngleOffsetZ: 0,
            },
          ],
          AreaSpawns: [...(c.Hit?.AreaSpawns ?? [])],
          CasterBuffs: [...(c.Hit?.CasterBuffs ?? [])],
          Heal: c.Hit?.Heal ?? 0,
        },
      }
    })
  }

  if (kind === 'area') {
    logic.Clips = logic.Clips.map((c, i) => {
      if (i !== index) return c
      return {
        ...c,
        Hit: {
          AttackType: c.Hit?.AttackType ?? '',
          CasterFeedbackType: c.Hit?.CasterFeedbackType ?? '',
          ShapeHits: [...(c.Hit?.ShapeHits ?? [])],
          ProjectileSpawns: [...(c.Hit?.ProjectileSpawns ?? [])],
          AreaSpawns: [
            ...(c.Hit?.AreaSpawns ?? []),
            {
              Name: '新区域',
              Anchor: defaultAnchor({ SelectorType: 2 }),
              Duration: 3,
              TickInterval: 0.5,
              ReplaceSame: true,
              Shape: {
                ShapeType: 1,
                SizeX: 2,
                SizeY: 2,
                SizeZ: 0,
                OffsetX: 0,
                OffsetY: 0,
                OffsetZ: 0,
              },
            },
          ],
          CasterBuffs: [...(c.Hit?.CasterBuffs ?? [])],
          Heal: c.Hit?.Heal ?? 0,
        },
      }
    })
  }

  return { ...file, Logic: logic }
}

export function removeFlowNode(
  file: SkillConfigFile,
  node: FlowNode,
): SkillConfigFile {
  if (node.kind === 'target' || node.kind === 'cast') return file

  let clips = [...(file.Logic.Clips ?? [])]

  if (node.kind === 'judgment' && node.clipIndex != null && node.shapeIndex != null) {
    const ci = node.clipIndex
    const si = node.shapeIndex
    clips = clips.map((c, i) => {
      if (i !== ci || !c.Hit) return c
      return {
        ...c,
        Hit: {
          ...c.Hit,
          ShapeHits: (c.Hit.ShapeHits ?? []).filter((_, j) => j !== si),
        },
      }
    })
  }

  if (node.kind === 'projectile' && node.clipIndex != null && node.spawnIndex != null) {
    const ci = node.clipIndex
    const si = node.spawnIndex
    clips = clips.map((c, i) => {
      if (i !== ci || !c.Hit) return c
      return {
        ...c,
        Hit: {
          ...c.Hit,
          ProjectileSpawns: (c.Hit.ProjectileSpawns ?? []).filter((_, j) => j !== si),
        },
      }
    })
  }

  if (node.kind === 'area' && node.clipIndex != null && node.areaIndex != null) {
    const ci = node.clipIndex
    const ai = node.areaIndex
    clips = clips.map((c, i) => {
      if (i !== ci || !c.Hit) return c
      return {
        ...c,
        Hit: {
          ...c.Hit,
          AreaSpawns: (c.Hit.AreaSpawns ?? []).filter((_, j) => j !== ai),
        },
      }
    })
  }

  if (node.kind === 'motion' && node.clipIndex != null) {
    clips = clips.filter((_, i) => i !== node.clipIndex)
  }

  if (node.kind === 'window') {
    clips = clips.filter(
      (c) =>
        !(
          c.Track === 13 ||
          c.Track === 14 ||
          c.Key === 'AllowCancel' ||
          c.Key === 'AcceptInput' ||
          c.Key === 'Recovery' ||
          c.Key === 'End'
        ),
    )
  }

  if (node.kind === 'presentation' && node.clipIndex != null) {
    const presentationClips = [...(file.Presentation?.Clips ?? [])].filter(
      (_, i) => i !== node.clipIndex,
    )
    return {
      ...file,
      Presentation: {
        SkillId: file.Presentation?.SkillId ?? file.Logic.SkillId,
        Clips: presentationClips,
        CastVfxModule: file.Presentation?.CastVfxModule,
        HitImpactModule: file.Presentation?.HitImpactModule,
        DefaultAnimKey: file.Presentation?.DefaultAnimKey,
        SuppressCastBurst: file.Presentation?.SuppressCastBurst,
      },
    }
  }

  clips = clips.map((c) => {
    if (!c.Hit) return c
    const empty =
      !(c.Hit.ShapeHits?.length) &&
      !(c.Hit.ProjectileSpawns?.length) &&
      !(c.Hit.AreaSpawns?.length) &&
      !(c.Hit.CasterBuffs?.length) &&
      !(c.Hit.Heal && c.Hit.Heal > 0)
    if (!empty) return c
    return { ...c, Hit: null }
  })

  return { ...file, Logic: { ...file.Logic, Clips: clips } }
}

function nextTime(clips: SkillClip[]): number {
  if (!clips.length) return 0.1
  return Number(
    (Math.max(...clips.map((c) => c.Time + (c.Duration || 0))) + 0.05).toFixed(2),
  )
}
