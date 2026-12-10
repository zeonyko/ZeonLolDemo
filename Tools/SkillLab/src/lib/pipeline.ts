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

export interface FlowNode {
  id: string
  kind: FlowNodeKind
  title: string
  /** 关联逻辑轨 Clip，便于点选同步时间轴 */
  clipRef?: ClipRef
  clipIndex?: number
  shapeIndex?: number
  spawnIndex?: number
  areaIndex?: number
  time?: number
}

export interface FlowEdge {
  id: string
  from: string
  to: string
}

export type AddableFlowKind = 'judgment' | 'projectile' | 'motion' | 'area' | 'window'

export const ADDABLE_FLOW: Array<{ kind: AddableFlowKind; title: string }> = [
  { kind: 'judgment', title: '判定节点' },
  { kind: 'projectile', title: '投射物' },
  { kind: 'motion', title: '位移' },
  { kind: 'area', title: '区域' },
  { kind: 'window', title: '窗口收招' },
]

/** 从技能数据展开为可连线的效果节点（判定体各自独立） */
export function buildFlowGraph(file: SkillConfigFile): {
  nodes: FlowNode[]
  edges: FlowEdge[]
} {
  const nodes: FlowNode[] = [
    { id: 'target', kind: 'target', title: '目标选择' },
    { id: 'cast', kind: 'cast', title: '施放规则' },
  ]

  const effectNodes: FlowNode[] = []

  listShapeHits(file).forEach((row, i) => {
    effectNodes.push({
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
    effectNodes.push({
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
    effectNodes.push({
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
      effectNodes.push({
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
    effectNodes.push({
      id: 'window',
      kind: 'window',
      title: '窗口收招',
      clipRef: first >= 0 ? { side: 'logic', index: first } : undefined,
      clipIndex: first >= 0 ? first : undefined,
      time: first >= 0 ? file.Logic.Clips[first].Time : undefined,
    })
  }

  effectNodes.sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
  nodes.push(...effectNodes)

  const edges: FlowEdge[] = [{ id: 'e-target-cast', from: 'target', to: 'cast' }]
  if (effectNodes.length > 0) {
    edges.push({
      id: 'e-cast-first',
      from: 'cast',
      to: effectNodes[0].id,
    })
    for (let i = 0; i < effectNodes.length - 1; i++) {
      edges.push({
        id: `e-${effectNodes[i].id}-${effectNodes[i + 1].id}`,
        from: effectNodes[i].id,
        to: effectNodes[i + 1].id,
      })
    }
  }

  return { nodes, edges }
}

export function addFlowNode(
  file: SkillConfigFile,
  kind: AddableFlowKind,
): SkillConfigFile {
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
