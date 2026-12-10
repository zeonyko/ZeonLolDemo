import type { FlowNode } from './pipeline'
import { presentationTrackTitle } from './pipeline'
import {
  SHAPE_TYPE_LABELS,
  SKILL_TYPE_LABELS,
  TARGET_TYPE_LABELS,
  type SkillConfigFile,
} from '../types/skill'

const RELATION = ['自身', '友军', '敌军'] as const

export function nodeSummaryLines(
  file: SkillConfigFile,
  node: FlowNode,
): Array<{ label: string; value: string }> {
  const logic = file.Logic
  switch (node.kind) {
    case 'target':
      return [
        {
          label: '瞄准',
          value: TARGET_TYPE_LABELS[logic.AllowedTargets] ?? String(logic.AllowedTargets),
        },
        { label: '射程', value: String(logic.CastRange) },
      ]
    case 'cast':
      return [
        {
          label: '类型',
          value: SKILL_TYPE_LABELS[logic.Type] ?? String(logic.Type),
        },
        { label: '冷却', value: `${logic.Cooldown}s` },
        { label: '蓝耗', value: String(logic.CostMana) },
      ]
    case 'judgment': {
      const shape =
        node.clipIndex != null && node.shapeIndex != null
          ? logic.Clips[node.clipIndex]?.Hit?.ShapeHits?.[node.shapeIndex]
          : null
      if (!shape) return [{ label: '状态', value: '缺失' }]
      return [
        {
          label: '判定形状',
          value: SHAPE_TYPE_LABELS[shape.Shape?.ShapeType ?? 0] ?? '—',
        },
        {
          label: '范围',
          value: `${shape.Shape?.SizeX ?? 0} × ${shape.Shape?.SizeY ?? 0}`,
        },
        {
          label: '目标阵营',
          value: RELATION[shape.Anchor?.Relation ?? 2] ?? '—',
        },
      ]
    }
    case 'projectile': {
      const spawn =
        node.clipIndex != null && node.spawnIndex != null
          ? logic.Clips[node.clipIndex]?.Hit?.ProjectileSpawns?.[node.spawnIndex]
          : null
      return [
        { label: '弹道', value: String(spawn?.ProjectileId ?? '—') },
        {
          label: '时刻',
          value: node.time != null ? `${node.time.toFixed(2)}s` : '—',
        },
      ]
    }
    case 'motion': {
      const clip =
        node.clipIndex != null ? logic.Clips[node.clipIndex] : null
      return [
        { label: '距离', value: String(clip?.Motion?.Distance ?? 0) },
        { label: 'Key', value: clip?.Key ?? '—' },
      ]
    }
    case 'area': {
      const area =
        node.clipIndex != null && node.areaIndex != null
          ? logic.Clips[node.clipIndex]?.Hit?.AreaSpawns?.[node.areaIndex]
          : null
      return [
        { label: '持续', value: `${area?.Duration ?? 0}s` },
        { label: 'Tick', value: `${area?.TickInterval ?? 0}s` },
      ]
    }
    case 'window':
      return [{ label: '提示', value: '取消 / 接招 / End' }]
    case 'presentation': {
      const clip =
        node.clipIndex != null
          ? file.Presentation?.Clips?.[node.clipIndex]
          : null
      return [
        {
          label: '轨道',
          value: presentationTrackTitle(clip?.Track ?? node.presentationTrack ?? 2),
        },
        { label: 'Key', value: clip?.Key || '—' },
        { label: 'Param', value: clip?.Param || '—' },
      ]
    }
  }
}

export function kindAccent(kind: FlowNode['kind']): string {
  switch (kind) {
    case 'target':
      return '#6ea8fe'
    case 'cast':
      return '#3dd6c6'
    case 'judgment':
      return '#f0a66e'
    case 'projectile':
      return '#f0c36e'
    case 'motion':
      return '#ff7a90'
    case 'area':
      return '#9b8cff'
    case 'window':
      return '#8fd14f'
    case 'presentation':
      return '#c9a227'
  }
}

export function kindTitle(kind: FlowNode['kind']): string {
  switch (kind) {
    case 'target':
      return '目标'
    case 'cast':
      return '施放'
    case 'judgment':
      return '判定 · Hit'
    case 'projectile':
      return '投射物'
    case 'motion':
      return '位移'
    case 'area':
      return '区域'
    case 'window':
      return '窗口'
    case 'presentation':
      return '表现'
  }
}
