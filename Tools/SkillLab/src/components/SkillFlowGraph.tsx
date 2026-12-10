import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { projectileCatalog } from '../data/projectiles'
import {
  ADDABLE_FLOW,
  addFlowNode,
  buildFlowGraph,
  removeFlowNode,
  type AddableFlowKind,
  type FlowNode,
} from '../lib/pipeline'
import { updateHitClip } from '../lib/skillMutations'
import type {
  ClipRef,
  SkillClip,
  SkillConfigFile,
  SkillShapeHitPayload,
} from '../types/skill'
import {
  SHAPE_TYPE_LABELS,
  SKILL_TYPE_LABELS,
  TARGET_TYPE_LABELS,
} from '../types/skill'

interface Props {
  file: SkillConfigFile
  selectedId: string | null
  onSelect: (node: FlowNode) => void
  onChange: (file: SkillConfigFile) => void
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}

type Port = { x: number; y: number }

export function SkillFlowGraph({
  file,
  selectedId,
  onSelect,
  onChange,
  onPatchLogic,
  onPatchClip,
}: Props) {
  const { nodes, edges } = useMemo(() => buildFlowGraph(file), [file])
  const wrapRef = useRef<HTMLDivElement>(null)
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [ports, setPorts] = useState<Record<string, { in: Port; out: Port }>>(
    {},
  )
  const [size, setSize] = useState({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return

    const measure = () => {
      const wr = wrap.getBoundingClientRect()
      const next: Record<string, { in: Port; out: Port }> = {}
      for (const node of nodes) {
        const el = nodeRefs.current[node.id]
        if (!el) continue
        const r = el.getBoundingClientRect()
        const midY = r.top - wr.top + r.height / 2 + wrap.scrollTop
        next[node.id] = {
          in: { x: r.left - wr.left + wrap.scrollLeft, y: midY },
          out: {
            x: r.right - wr.left + wrap.scrollLeft,
            y: midY,
          },
        }
      }
      setPorts(next)
      setSize({
        w: Math.max(wrap.scrollWidth, wr.width),
        h: Math.max(wrap.scrollHeight, wr.height),
      })
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(wrap)
    nodes.forEach((n) => {
      const el = nodeRefs.current[n.id]
      if (el) ro.observe(el)
    })
    return () => ro.disconnect()
  }, [nodes, file])

  function add(kind: AddableFlowKind) {
    onChange(addFlowNode(file, kind))
  }

  function remove(node: FlowNode) {
    onChange(removeFlowNode(file, node))
  }

  return (
    <div className="flow-graph">
      <div className="flow-graph-head">
        <div>
          <div className="pipeline-title">技能效果链路</div>
          <div className="pipeline-sub">
            节点即效果 · 框内直接改参数 · 连线表示执行顺序 · 时刻交给下方时间轴
          </div>
        </div>
        <div className="pipeline-add">
          <span className="preset-label">添加节点</span>
          {ADDABLE_FLOW.map((m) => (
            <button key={m.kind} type="button" onClick={() => add(m.kind)}>
              + {m.title}
            </button>
          ))}
        </div>
      </div>

      <div className="flow-graph-scroll" ref={wrapRef}>
        <svg
          className="flow-edges"
          width={size.w || '100%'}
          height={size.h || '100%'}
          aria-hidden
        >
          <defs>
            <marker
              id="flow-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-faint)" />
            </marker>
          </defs>
          {edges.map((e) => {
            const a = ports[e.from]?.out
            const b = ports[e.to]?.in
            if (!a || !b) return null
            const dx = Math.max(40, (b.x - a.x) * 0.45)
            const d = `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`
            return (
              <path
                key={e.id}
                d={d}
                fill="none"
                stroke="var(--text-faint)"
                strokeWidth="2"
                markerEnd="url(#flow-arrow)"
              />
            )
          })}
        </svg>

        <div className="flow-nodes-row">
          {nodes.map((node) => (
            <div
              key={node.id}
              className={`flow-node kind-${node.kind}${selectedId === node.id ? ' selected' : ''}`}
              ref={(el) => {
                nodeRefs.current[node.id] = el
              }}
              onClick={() => onSelect(node)}
            >
              <div className="flow-node-head">
                <span className="flow-node-kind">{kindLabel(node.kind)}</span>
                {node.time != null && (
                  <span className="flow-node-time">@{node.time.toFixed(2)}s</span>
                )}
                {node.kind !== 'target' && node.kind !== 'cast' && (
                  <button
                    type="button"
                    className="flow-node-remove"
                    title="移除节点"
                    onClick={(e) => {
                      e.stopPropagation()
                      remove(node)
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="flow-node-title">{node.title}</div>
              <div
                className="flow-node-body"
                onClick={(e) => e.stopPropagation()}
              >
                {node.kind === 'target' && (
                  <TargetFields file={file} onPatchLogic={onPatchLogic} />
                )}
                {node.kind === 'cast' && (
                  <CastFields file={file} onPatchLogic={onPatchLogic} />
                )}
                {node.kind === 'judgment' &&
                  node.clipIndex != null &&
                  node.shapeIndex != null && (
                    <JudgmentFields
                      file={file}
                      clipIndex={node.clipIndex}
                      shapeIndex={node.shapeIndex}
                      onPatchLogic={onPatchLogic}
                    />
                  )}
                {node.kind === 'projectile' &&
                  node.clipIndex != null &&
                  node.spawnIndex != null && (
                    <ProjectileFields
                      file={file}
                      clipIndex={node.clipIndex}
                      spawnIndex={node.spawnIndex}
                      onPatchLogic={onPatchLogic}
                    />
                  )}
                {node.kind === 'motion' && node.clipIndex != null && (
                  <MotionFields
                    file={file}
                    clipIndex={node.clipIndex}
                    onPatchClip={onPatchClip}
                  />
                )}
                {node.kind === 'area' &&
                  node.clipIndex != null &&
                  node.areaIndex != null && (
                    <AreaFields
                      file={file}
                      clipIndex={node.clipIndex}
                      areaIndex={node.areaIndex}
                      onPatchLogic={onPatchLogic}
                    />
                  )}
                {node.kind === 'window' && (
                  <div className="flow-hint">
                    取消 / 接招 / End 时刻请在时间轴调整
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function kindLabel(kind: FlowNode['kind']): string {
  switch (kind) {
    case 'target':
      return '目标'
    case 'cast':
      return '施放'
    case 'judgment':
      return '判定'
    case 'projectile':
      return '投射物'
    case 'motion':
      return '位移'
    case 'area':
      return '区域'
    case 'window':
      return '窗口'
  }
}

function TargetFields({
  file,
  onPatchLogic,
}: {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const logic = file.Logic
  return (
    <div className="flow-fields">
      <label>
        瞄准
        <select
          value={logic.AllowedTargets}
          onChange={(e) =>
            onPatchLogic({ AllowedTargets: Number(e.target.value) })
          }
        >
          {Object.entries(TARGET_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        射程
        <input
          type="number"
          step="0.1"
          value={logic.CastRange}
          onChange={(e) => onPatchLogic({ CastRange: Number(e.target.value) })}
        />
      </label>
      <label>
        朝向目标
        <select
          value={logic.OrientToTargetOnCast ? 1 : 0}
          onChange={(e) =>
            onPatchLogic({
              OrientToTargetOnCast: Number(e.target.value) === 1,
            })
          }
        >
          <option value={1}>是</option>
          <option value={0}>否</option>
        </select>
      </label>
    </div>
  )
}

function CastFields({
  file,
  onPatchLogic,
}: {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const logic = file.Logic
  return (
    <div className="flow-fields">
      <label>
        类型
        <select
          value={logic.Type}
          onChange={(e) => onPatchLogic({ Type: Number(e.target.value) })}
        >
          {Object.entries(SKILL_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        冷却
        <input
          type="number"
          step="0.1"
          value={logic.Cooldown}
          onChange={(e) => onPatchLogic({ Cooldown: Number(e.target.value) })}
        />
      </label>
      <label>
        蓝耗
        <input
          type="number"
          value={logic.CostMana}
          onChange={(e) => onPatchLogic({ CostMana: Number(e.target.value) })}
        />
      </label>
      <label>
        眩晕可放
        <select
          value={logic.CanCastInStun ? 1 : 0}
          onChange={(e) =>
            onPatchLogic({ CanCastInStun: Number(e.target.value) === 1 })
          }
        >
          <option value={0}>否</option>
          <option value={1}>是</option>
        </select>
      </label>
    </div>
  )
}

function JudgmentFields({
  file,
  clipIndex,
  shapeIndex,
  onPatchLogic,
}: {
  file: SkillConfigFile
  clipIndex: number
  shapeIndex: number
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const shape = file.Logic.Clips[clipIndex]?.Hit?.ShapeHits?.[shapeIndex]
  if (!shape) return null

  function patch(
    mutator: (shape: SkillShapeHitPayload) => SkillShapeHitPayload,
  ) {
    onPatchLogic({
      Clips: updateHitClip(file, clipIndex, (hit) => {
        const shapes = [...(hit.ShapeHits ?? [])]
        shapes[shapeIndex] = mutator(shapes[shapeIndex])
        return { ...hit, ShapeHits: shapes }
      }),
    })
  }

  return (
    <div className="flow-fields">
      <label className="full">
        名称
        <input
          value={shape.Name ?? ''}
          onChange={(e) => patch((s) => ({ ...s, Name: e.target.value }))}
        />
      </label>
      <label>
        形状
        <select
          value={shape.Shape?.ShapeType ?? 0}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Shape: {
                ...(s.Shape ?? {
                  ShapeType: 0,
                  SizeX: 1,
                  SizeY: 1,
                  SizeZ: 0,
                  OffsetX: 0,
                  OffsetY: 0,
                  OffsetZ: 0,
                }),
                ShapeType: Number(e.target.value),
              },
            }))
          }
        >
          {Object.entries(SHAPE_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        宽
        <input
          type="number"
          step="0.1"
          value={shape.Shape?.SizeX ?? 0}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Shape: { ...s.Shape!, SizeX: Number(e.target.value) },
            }))
          }
        />
      </label>
      <label>
        高/深
        <input
          type="number"
          step="0.1"
          value={shape.Shape?.SizeY ?? 0}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Shape: { ...s.Shape!, SizeY: Number(e.target.value) },
            }))
          }
        />
      </label>
      <label>
        阵营
        <select
          value={shape.Anchor?.Relation ?? 2}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Anchor: { ...s.Anchor, Relation: Number(e.target.value) },
            }))
          }
        >
          <option value={0}>自身</option>
          <option value={1}>友军</option>
          <option value={2}>敌军</option>
        </select>
      </label>
      <label>
        人数
        <input
          type="number"
          value={shape.Anchor?.MaxTargetCount ?? 1}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Anchor: {
                ...s.Anchor,
                MaxTargetCount: Number(e.target.value),
              },
            }))
          }
        />
      </label>
      <label>
        伤害
        <input
          type="number"
          value={shape.Effect?.Damage?.BaseDamage ?? 0}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Effect: {
                ...s.Effect,
                Damage: {
                  BaseDamage: Number(e.target.value),
                  Coefficient: s.Effect?.Damage?.Coefficient ?? 1,
                  DamageType: s.Effect?.Damage?.DamageType ?? 0,
                },
              },
            }))
          }
        />
      </label>
      <label>
        击退
        <input
          type="number"
          step="0.1"
          value={shape.Effect?.KnockbackDistance ?? 0}
          onChange={(e) =>
            patch((s) => ({
              ...s,
              Effect: {
                ...s.Effect,
                KnockbackDistance: Number(e.target.value),
              },
            }))
          }
        />
      </label>
    </div>
  )
}

function ProjectileFields({
  file,
  clipIndex,
  spawnIndex,
  onPatchLogic,
}: {
  file: SkillConfigFile
  clipIndex: number
  spawnIndex: number
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const spawn =
    file.Logic.Clips[clipIndex]?.Hit?.ProjectileSpawns?.[spawnIndex]
  if (!spawn) return null

  return (
    <div className="flow-fields">
      <label className="full">
        弹道 ID
        <select
          value={spawn.ProjectileId}
          onChange={(e) => {
            const ProjectileId = Number(e.target.value)
            onPatchLogic({
              Clips: updateHitClip(file, clipIndex, (hit) => {
                const list = [...(hit.ProjectileSpawns ?? [])]
                list[spawnIndex] = { ...list[spawnIndex], ProjectileId }
                return { ...hit, ProjectileSpawns: list }
              }),
            })
          }}
        >
          {projectileCatalog.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id} · {p.name}
            </option>
          ))}
          {!projectileCatalog.some((p) => p.id === spawn.ProjectileId) && (
            <option value={spawn.ProjectileId}>{spawn.ProjectileId}</option>
          )}
        </select>
      </label>
    </div>
  )
}

function MotionFields({
  file,
  clipIndex,
  onPatchClip,
}: {
  file: SkillConfigFile
  clipIndex: number
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}) {
  const clip = file.Logic.Clips[clipIndex]
  if (!clip) return null
  return (
    <div className="flow-fields">
      <label>
        距离
        <input
          type="number"
          step="0.1"
          value={clip.Motion?.Distance ?? 0}
          onChange={(e) =>
            onPatchClip(
              { side: 'logic', index: clipIndex },
              {
                Motion: {
                  MotionType: clip.Motion?.MotionType ?? 1,
                  Distance: Number(e.target.value),
                  TargetType: clip.Motion?.TargetType ?? 1,
                  CollisionPolicy: clip.Motion?.CollisionPolicy ?? 0,
                },
              },
            )
          }
        />
      </label>
      <label>
        Key
        <input
          value={clip.Key}
          onChange={(e) =>
            onPatchClip(
              { side: 'logic', index: clipIndex },
              { Key: e.target.value },
            )
          }
        />
      </label>
    </div>
  )
}

function AreaFields({
  file,
  clipIndex,
  areaIndex,
  onPatchLogic,
}: {
  file: SkillConfigFile
  clipIndex: number
  areaIndex: number
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const area = file.Logic.Clips[clipIndex]?.Hit?.AreaSpawns?.[areaIndex]
  if (!area) return null
  return (
    <div className="flow-fields">
      <label className="full">
        名称
        <input
          value={area.Name ?? ''}
          onChange={(e) => {
            const Name = e.target.value
            onPatchLogic({
              Clips: updateHitClip(file, clipIndex, (hit) => {
                const list = [...(hit.AreaSpawns ?? [])]
                list[areaIndex] = { ...list[areaIndex], Name }
                return { ...hit, AreaSpawns: list }
              }),
            })
          }}
        />
      </label>
      <label>
        持续
        <input
          type="number"
          step="0.1"
          value={area.Duration}
          onChange={(e) => {
            const Duration = Number(e.target.value)
            onPatchLogic({
              Clips: updateHitClip(file, clipIndex, (hit) => {
                const list = [...(hit.AreaSpawns ?? [])]
                list[areaIndex] = { ...list[areaIndex], Duration }
                return { ...hit, AreaSpawns: list }
              }),
            })
          }}
        />
      </label>
      <label>
        Tick
        <input
          type="number"
          step="0.1"
          value={area.TickInterval}
          onChange={(e) => {
            const TickInterval = Number(e.target.value)
            onPatchLogic({
              Clips: updateHitClip(file, clipIndex, (hit) => {
                const list = [...(hit.AreaSpawns ?? [])]
                list[areaIndex] = { ...list[areaIndex], TickInterval }
                return { ...hit, AreaSpawns: list }
              }),
            })
          }}
        />
      </label>
    </div>
  )
}
