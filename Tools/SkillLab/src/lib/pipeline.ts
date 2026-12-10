import type { SemanticKind, SemanticNode } from './chain'
import { buildSemanticChain } from './chain'
import {
  defaultAnchor,
  defaultShapeHit,
  ensureHitClipIndex,
  listAreaSpawns,
  listProjectileSpawns,
  listShapeHits,
} from './skillMutations'
import type { SkillConfigFile, SkillClip } from '../types/skill'
import { projectileCatalog } from '../data/projectiles'

/** 流水线积木：可自由组合的通用模块 */
export type PipelineModuleKind =
  | 'target'
  | 'cast'
  | 'motion'
  | 'judgment'
  | 'projectile'
  | 'area'
  | 'window'

export interface PipelineModuleDef {
  kind: PipelineModuleKind
  title: string
  blurb: string
  required?: boolean
}

export const PIPELINE_CATALOG: PipelineModuleDef[] = [
  { kind: 'target', title: '目标选择', blurb: '瞄谁、打谁', required: true },
  { kind: 'cast', title: '施放规则', blurb: '类型 / CD / 蓝耗', required: true },
  { kind: 'motion', title: '位移', blurb: '闪现 / 冲刺 / 跳跃' },
  { kind: 'judgment', title: '判定', blurb: '形状碰撞与伤害' },
  { kind: 'projectile', title: '投射物', blurb: '发射弹道' },
  { kind: 'area', title: '区域', blurb: '地面持续区' },
  { kind: 'window', title: '窗口收招', blurb: '取消 / 接招 / End' },
]

const ORDER: PipelineModuleKind[] = PIPELINE_CATALOG.map((d) => d.kind)

export function kindPresent(file: SkillConfigFile, kind: PipelineModuleKind): boolean {
  const clips = file.Logic.Clips ?? []
  switch (kind) {
    case 'target':
    case 'cast':
      return true
    case 'motion':
      return clips.some(
        (c) => c.Track === 12 || !!c.Motion || c.Key.startsWith('Commit'),
      )
    case 'judgment':
      return listShapeHits(file).length > 0
    case 'projectile':
      return listProjectileSpawns(file).length > 0
    case 'area':
      return listAreaSpawns(file).length > 0
    case 'window':
      return clips.some(
        (c) =>
          c.Track === 13 ||
          c.Track === 14 ||
          c.Key === 'AllowCancel' ||
          c.Key === 'AcceptInput' ||
          c.Key === 'Recovery' ||
          c.Key === 'End',
      )
  }
}

/** 从技能数据推导当前流水线上的模块（固定阅读顺序） */
export function buildPipelineModules(file: SkillConfigFile): PipelineModuleKind[] {
  return ORDER.filter((k) => kindPresent(file, k))
}

export function pipelineCardSummary(
  file: SkillConfigFile,
  kind: PipelineModuleKind,
): { subtitle: string; details: string[] } {
  const node = buildSemanticChain(file).find((n) => mapKind(n.kind) === kind)
  if (node) return { subtitle: node.subtitle, details: node.details.slice(0, 3) }

  switch (kind) {
    case 'target':
      return { subtitle: '未配置', details: [] }
    case 'cast':
      return { subtitle: '未配置', details: [] }
    case 'motion':
      return { subtitle: '点击配置位移', details: [] }
    case 'judgment':
      return { subtitle: '点击添加判定', details: [] }
    case 'projectile':
      return { subtitle: '点击添加投射物', details: [] }
    case 'area':
      return { subtitle: '点击添加区域', details: [] }
    case 'window':
      return { subtitle: '点击添加窗口', details: [] }
  }
}

function mapKind(k: SemanticKind): PipelineModuleKind | null {
  switch (k) {
    case 'target':
      return 'target'
    case 'cast':
      return 'cast'
    case 'motion':
      return 'motion'
    case 'collision':
    case 'effect':
      return 'judgment'
    case 'projectile':
      return 'projectile'
    case 'area':
      return 'area'
    case 'window':
    case 'end':
      return 'window'
    default:
      return null
  }
}

export function semanticIdForModule(kind: PipelineModuleKind): string {
  switch (kind) {
    case 'judgment':
      return 'collision'
    case 'window':
      return 'window'
    default:
      return kind
  }
}

/** 往技能里挂上某模块的最小数据，使其出现在流水线 */
export function addModuleToSkill(
  file: SkillConfigFile,
  kind: PipelineModuleKind,
): SkillConfigFile {
  if (kindPresent(file, kind) && (kind === 'target' || kind === 'cast')) {
    return file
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
  }

  if (kind === 'judgment') {
    const { clips, index } = ensureHitClipIndex({ ...file, Logic: logic })
    logic.Clips = clips.map((c, i) => {
      if (i !== index) return c
      const shapes = [...(c.Hit?.ShapeHits ?? [])]
      if (shapes.length === 0) shapes.push(defaultShapeHit())
      return {
        ...c,
        Hit: {
          AttackType: c.Hit?.AttackType ?? '',
          CasterFeedbackType: c.Hit?.CasterFeedbackType ?? '',
          ShapeHits: shapes,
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
    const { clips, index } = ensureHitClipIndex({ ...file, Logic: logic })
    logic.Clips = clips.map((c, i) => {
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
    const { clips, index } = ensureHitClipIndex({ ...file, Logic: logic })
    logic.Clips = clips.map((c, i) => {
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
  }

  return { ...file, Logic: logic }
}

/** 从技能移除某模块相关数据（目标/施放保留字段，只清可选积木） */
export function removeModuleFromSkill(
  file: SkillConfigFile,
  kind: PipelineModuleKind,
): SkillConfigFile {
  if (kind === 'target' || kind === 'cast') return file
  let clips = [...(file.Logic.Clips ?? [])]

  if (kind === 'motion') {
    clips = clips.filter(
      (c) => !(c.Track === 12 || c.Motion || c.Key.startsWith('Commit')),
    )
  }
  if (kind === 'judgment') {
    clips = clips.map((c) => {
      if (!c.Hit) return c
      return {
        ...c,
        Hit: { ...c.Hit, ShapeHits: [] },
      }
    })
  }
  if (kind === 'projectile') {
    clips = clips.map((c) => {
      if (!c.Hit) return c
      return {
        ...c,
        Hit: { ...c.Hit, ProjectileSpawns: [] },
      }
    })
  }
  if (kind === 'area') {
    clips = clips.map((c) => {
      if (!c.Hit) return c
      return {
        ...c,
        Hit: { ...c.Hit, AreaSpawns: [] },
      }
    })
  }
  if (kind === 'window') {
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

  // 清掉空 Hit
  clips = clips.map((c) => {
    if (!c.Hit) return c
    const empty =
      !(c.Hit.ShapeHits?.length) &&
      !(c.Hit.ProjectileSpawns?.length) &&
      !(c.Hit.AreaSpawns?.length) &&
      !(c.Hit.CasterBuffs?.length) &&
      !(c.Hit.Heal && c.Hit.Heal > 0)
    if (!empty) return c
    if (c.Key === 'Hit') {
      return { ...c, Hit: null }
    }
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

export function toSemanticNode(
  file: SkillConfigFile,
  kind: PipelineModuleKind,
): SemanticNode | null {
  const id = semanticIdForModule(kind)
  return buildSemanticChain(file).find((n) => n.id === id) ?? null
}
