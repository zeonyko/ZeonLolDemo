import type { ReactNode } from 'react'
import { projectileCatalog } from '../data/projectiles'
import type { FlowNode } from '../lib/pipeline'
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
import { kindTitle } from '../lib/nodeSummary'

interface Props {
  file: SkillConfigFile
  node: FlowNode | null
  selectedClip?: ClipRef | null
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}

export function NodeInspector({
  file,
  node,
  selectedClip = null,
  onPatchLogic,
  onPatchClip,
  collapsed,
  onToggleCollapse,
}: Props) {
  const presentationFromClip =
    !node &&
    selectedClip?.side === 'presentation' &&
    file.Presentation?.Clips?.[selectedClip.index]
      ? ({
          id: `presentation:${selectedClip.index}`,
          kind: 'presentation' as const,
          title:
            file.Presentation.Clips[selectedClip.index].Param?.trim() ||
            file.Presentation.Clips[selectedClip.index].Key ||
            '表现',
          clipRef: selectedClip,
          clipIndex: selectedClip.index,
          time: file.Presentation.Clips[selectedClip.index].Time,
          presentationTrack: file.Presentation.Clips[selectedClip.index].Track,
        } satisfies FlowNode)
      : null

  const logicClipFromSelection =
    !node &&
    selectedClip?.side === 'logic' &&
    file.Logic.Clips[selectedClip.index]
      ? selectedClip
      : null

  const active = node ?? presentationFromClip

  if (collapsed) {
    return (
      <div className="inspector-dock collapsed">
        <button type="button" className="dock-expand" onClick={onToggleCollapse}>
          属性
        </button>
      </div>
    )
  }

  return (
    <div className="inspector-dock">
      <div className="inspector-dock-head">
        <div>
          <div className="panel-kicker">属性检查器</div>
          <div className="inspector-dock-title">
            {active
              ? `${kindTitle(active.kind)} · ${active.title}`
              : selectedClip
                ? `Clip · ${selectedClip.side}:${selectedClip.index}`
                : '未选中节点'}
          </div>
        </div>
        {onToggleCollapse && (
          <button type="button" className="ghost" onClick={onToggleCollapse}>
            收起
          </button>
        )}
      </div>

      <div className="inspector-dock-body">
        {!active && !logicClipFromSelection && (
          <div className="empty-soft">
            在画布选中节点，或在时间轴选中 Clip 后，在此编辑参数。
          </div>
        )}
        {active?.kind === 'target' && (
          <TargetInspect file={file} onPatchLogic={onPatchLogic} />
        )}
        {active?.kind === 'cast' && (
          <CastInspect file={file} onPatchLogic={onPatchLogic} />
        )}
        {active?.kind === 'judgment' &&
          active.clipIndex != null &&
          active.shapeIndex != null && (
            <JudgmentInspect
              file={file}
              clipIndex={active.clipIndex}
              shapeIndex={active.shapeIndex}
              onPatchLogic={onPatchLogic}
            />
          )}
        {active?.kind === 'projectile' &&
          active.clipIndex != null &&
          active.spawnIndex != null && (
            <ProjectileInspect
              file={file}
              clipIndex={active.clipIndex}
              spawnIndex={active.spawnIndex}
              onPatchLogic={onPatchLogic}
            />
          )}
        {active?.kind === 'motion' && active.clipIndex != null && (
          <MotionInspect
            file={file}
            clipIndex={active.clipIndex}
            onPatchClip={onPatchClip}
          />
        )}
        {active?.kind === 'area' &&
          active.clipIndex != null &&
          active.areaIndex != null && (
            <AreaInspect
              file={file}
              clipIndex={active.clipIndex}
              areaIndex={active.areaIndex}
              onPatchLogic={onPatchLogic}
            />
          )}
        {active?.kind === 'window' && (
          <div className="inspect-section">
            <p className="hint">
              窗口 Clip（AllowCancel / AcceptInput / End）的时刻请在时间轴调整；此节点仅作链路标记。
            </p>
            {active.clipRef && (
              <ClipTimingInspect
                file={file}
                clipRef={active.clipRef}
                onPatchClip={onPatchClip}
              />
            )}
          </div>
        )}
        {active?.kind === 'presentation' && active.clipIndex != null && (
          <PresentationInspect
            file={file}
            clipIndex={active.clipIndex}
            onPatchClip={onPatchClip}
          />
        )}
        {logicClipFromSelection && (
          <ClipTimingInspect
            file={file}
            clipRef={logicClipFromSelection}
            onPatchClip={onPatchClip}
          />
        )}
      </div>
    </div>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="inspect-section">
      <h4>{title}</h4>
      {children}
    </section>
  )
}

function TargetInspect({
  file,
  onPatchLogic,
}: {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const logic = file.Logic
  return (
    <>
      <Section title="基础属性">
        <div className="field-grid">
          <div className="field full">
            <label>瞄准 AllowedTargets</label>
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
          </div>
          <div className="field">
            <label>射程</label>
            <input
              type="number"
              step="0.1"
              value={logic.CastRange}
              onChange={(e) =>
                onPatchLogic({ CastRange: Number(e.target.value) })
              }
            />
          </div>
          <div className="field">
            <label>朝向目标</label>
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
          </div>
        </div>
      </Section>
    </>
  )
}

function CastInspect({
  file,
  onPatchLogic,
}: {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const logic = file.Logic
  return (
    <Section title="施放规则">
      <div className="field-grid">
        <div className="field">
          <label>类型</label>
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
        </div>
        <div className="field">
          <label>冷却</label>
          <input
            type="number"
            step="0.1"
            value={logic.Cooldown}
            onChange={(e) => onPatchLogic({ Cooldown: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>蓝耗</label>
          <input
            type="number"
            value={logic.CostMana}
            onChange={(e) => onPatchLogic({ CostMana: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>基础伤害</label>
          <input
            type="number"
            value={logic.Damage}
            onChange={(e) => onPatchLogic({ Damage: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>眩晕可放</label>
          <select
            value={logic.CanCastInStun ? 1 : 0}
            onChange={(e) =>
              onPatchLogic({ CanCastInStun: Number(e.target.value) === 1 })
            }
          >
            <option value={0}>否</option>
            <option value={1}>是</option>
          </select>
        </div>
      </div>
    </Section>
  )
}

function JudgmentInspect({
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
  if (!shape) return <div className="empty-soft">判定数据缺失</div>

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
    <>
      <Section title="基础属性">
        <div className="field-grid">
          <div className="field full">
            <label>节点名称</label>
            <input
              value={shape.Name ?? ''}
              onChange={(e) => patch((s) => ({ ...s, Name: e.target.value }))}
            />
          </div>
        </div>
      </Section>
      <Section title="判定形状">
        <div className="field-grid">
          <div className="field">
            <label>形状</label>
            <select
              value={shape.Shape?.ShapeType ?? 0}
              onChange={(e) =>
                patch((s) => ({
                  ...s,
                  Shape: { ...s.Shape!, ShapeType: Number(e.target.value) },
                }))
              }
            >
              {Object.entries(SHAPE_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>阵营</label>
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
          </div>
        </div>
      </Section>
      <Section title="空间参数">
        <div className="field-grid">
          <div className="field">
            <label>宽度</label>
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
          </div>
          <div className="field">
            <label>高度</label>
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
          </div>
          <div className="field">
            <label>OffsetZ</label>
            <input
              type="number"
              step="0.1"
              value={shape.Shape?.OffsetZ ?? 0}
              onChange={(e) =>
                patch((s) => ({
                  ...s,
                  Shape: { ...s.Shape!, OffsetZ: Number(e.target.value) },
                }))
              }
            />
          </div>
        </div>
      </Section>
      <Section title="目标筛选">
        <div className="field-grid">
          <div className="field">
            <label>人数限制</label>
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
          </div>
          <div className="field">
            <label>搜敌半径</label>
            <input
              type="number"
              step="0.1"
              value={shape.Anchor?.SearchRadius ?? 0}
              onChange={(e) =>
                patch((s) => ({
                  ...s,
                  Anchor: {
                    ...s.Anchor,
                    SearchRadius: Number(e.target.value),
                  },
                }))
              }
            />
          </div>
        </div>
      </Section>
      <Section title="伤害参数">
        <div className="field-grid">
          <div className="field">
            <label>伤害</label>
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
          </div>
          <div className="field">
            <label>击退</label>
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
          </div>
        </div>
      </Section>
      <details className="inspect-advanced">
        <summary>高级设置</summary>
        <p className="hint">
          Buff / RequireStatusFlags 等仍可在后续版本展开；时刻请用时间轴编辑关联
          Hit Clip。
        </p>
      </details>
    </>
  )
}

function ProjectileInspect({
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
    <Section title="投射物">
      <div className="field-grid">
        <div className="field full">
          <label>弹道 ID</label>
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
          </select>
        </div>
      </div>
    </Section>
  )
}

function MotionInspect({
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
    <Section title="位移">
      <div className="field-grid">
        <div className="field">
          <label>距离</label>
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
        </div>
        <div className="field">
          <label>Key</label>
          <input
            value={clip.Key}
            onChange={(e) =>
              onPatchClip(
                { side: 'logic', index: clipIndex },
                { Key: e.target.value },
              )
            }
          />
        </div>
      </div>
    </Section>
  )
}

function AreaInspect({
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
    <Section title="区域">
      <div className="field-grid">
        <div className="field full">
          <label>名称</label>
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
        </div>
        <div className="field">
          <label>持续</label>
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
        </div>
        <div className="field">
          <label>Tick</label>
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
        </div>
      </div>
    </Section>
  )
}

function PresentationInspect({
  file,
  clipIndex,
  onPatchClip,
}: {
  file: SkillConfigFile
  clipIndex: number
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}) {
  const clip = file.Presentation?.Clips?.[clipIndex]
  if (!clip) return <div className="empty-soft">表现 Clip 缺失</div>
  const ref: ClipRef = { side: 'presentation', index: clipIndex }

  return (
    <>
      <Section title="表现 Clip">
        <div className="field-grid">
          <div className="field">
            <label>轨道</label>
            <select
              value={clip.Track}
              onChange={(e) =>
                onPatchClip(ref, { Track: Number(e.target.value) })
              }
            >
              <option value={0}>0 · 动画</option>
              <option value={1}>1 · 音频</option>
              <option value={2}>2 · 特效</option>
              <option value={3}>3 · 镜头</option>
              <option value={4}>4 · 顿帧</option>
            </select>
          </div>
          <div className="field">
            <label>Key</label>
            <input
              value={clip.Key}
              onChange={(e) => onPatchClip(ref, { Key: e.target.value })}
            />
          </div>
          <div className="field full">
            <label>Param</label>
            <input
              value={clip.Param}
              onChange={(e) => onPatchClip(ref, { Param: e.target.value })}
            />
          </div>
        </div>
      </Section>
      <ClipTimingInspect file={file} clipRef={ref} onPatchClip={onPatchClip} />
    </>
  )
}

function ClipTimingInspect({
  file,
  clipRef,
  onPatchClip,
}: {
  file: SkillConfigFile
  clipRef: ClipRef
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}) {
  const clip =
    clipRef.side === 'logic'
      ? file.Logic.Clips[clipRef.index]
      : file.Presentation?.Clips?.[clipRef.index]
  if (!clip) return null
  return (
    <Section title="时间">
      <div className="field-grid">
        <div className="field">
          <label>开始时间</label>
          <input
            type="number"
            step="0.001"
            value={clip.Time}
            onChange={(e) =>
              onPatchClip(clipRef, { Time: Number(e.target.value) })
            }
          />
        </div>
        <div className="field">
          <label>时长</label>
          <input
            type="number"
            step="0.001"
            value={clip.Duration}
            onChange={(e) =>
              onPatchClip(clipRef, { Duration: Number(e.target.value) })
            }
          />
        </div>
        {clipRef.side === 'logic' && (
          <div className="field">
            <label>Track</label>
            <input
              type="number"
              value={clip.Track}
              onChange={(e) =>
                onPatchClip(clipRef, { Track: Number(e.target.value) })
              }
            />
          </div>
        )}
        {clipRef.side === 'logic' && (
          <>
            <div className="field">
              <label>Key</label>
              <input
                value={clip.Key}
                onChange={(e) =>
                  onPatchClip(clipRef, { Key: e.target.value })
                }
              />
            </div>
            <div className="field full">
              <label>Param</label>
              <input
                value={clip.Param}
                onChange={(e) =>
                  onPatchClip(clipRef, { Param: e.target.value })
                }
              />
            </div>
          </>
        )}
      </div>
    </Section>
  )
}
