import type { ReactNode } from 'react'
import {
  categorizeClip,
  clipCategoryLabel,
  clipEditKind,
  clipEditKindLabel,
  resolveClip,
} from '../lib/clipKinds'
import { updateHitClip } from '../lib/skillMutations'
import type {
  ClipRef,
  SkillClip,
  SkillConfigFile,
  SkillShapeHitPayload,
} from '../types/skill'
import { SHAPE_TYPE_LABELS } from '../types/skill'

interface Props {
  file: SkillConfigFile
  selected: ClipRef | null
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}

export function ClipInspector({
  file,
  selected,
  onPatchClip,
  onPatchLogic,
  collapsed,
  onToggleCollapse,
}: Props) {
  if (collapsed) {
    return (
      <div className="inspector-dock collapsed">
        <button type="button" className="dock-expand" onClick={onToggleCollapse}>
          Clip
        </button>
      </div>
    )
  }

  const clip = selected ? resolveClip(file, selected) : null
  const category = clip && selected ? categorizeClip(clip, selected.side) : null
  const editKind = clip && selected ? clipEditKind(clip, selected.side) : null

  return (
    <div className="inspector-dock">
      <div className="inspector-dock-head">
        <div>
          <div className="panel-kicker">Clip 属性检查器</div>
          <div className="inspector-dock-title">
            {clip
              ? `${clip.Key || 'Clip'}${clip.Param ? ` · ${clip.Param}` : ''}`
              : '未选中 Clip'}
          </div>
          {category && editKind && (
            <div className="inspector-badges" style={{ marginTop: 6 }}>
              <span className="badge">{clipCategoryLabel(category)}</span>
              <span className="badge accent">{clipEditKindLabel(editKind)}</span>
            </div>
          )}
        </div>
        {onToggleCollapse && (
          <button type="button" className="ghost" onClick={onToggleCollapse}>
            收起
          </button>
        )}
      </div>

      <div className="inspector-dock-body">
        {!clip || !selected ? (
          <div className="empty-soft">
            在时间轴选中 Clip 后，在此编辑时间与执行参数。技能目标/冷却等请用顶部「技能基础配置」。
          </div>
        ) : (
          <>
            <Section title="基础信息">
              <div className="field-grid">
                <div className="field">
                  <label>Key</label>
                  <input
                    value={clip.Key}
                    onChange={(e) =>
                      onPatchClip(selected, { Key: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Track</label>
                  <input
                    type="number"
                    value={clip.Track}
                    onChange={(e) =>
                      onPatchClip(selected, { Track: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field full">
                  <label>Param</label>
                  <input
                    value={clip.Param}
                    onChange={(e) =>
                      onPatchClip(selected, { Param: e.target.value })
                    }
                  />
                </div>
              </div>
            </Section>

            <Section title="时间参数">
              <div className="field-grid">
                <div className="field">
                  <label>开始时间</label>
                  <input
                    type="number"
                    step="0.001"
                    value={clip.Time}
                    onChange={(e) =>
                      onPatchClip(selected, { Time: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field">
                  <label>
                    {editKind === 'marker' ? '时长（Marker 可接近 0）' : '时长'}
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    value={clip.Duration}
                    onChange={(e) =>
                      onPatchClip(selected, {
                        Duration: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="field full">
                  <label>结束时间</label>
                  <input
                    readOnly
                    value={(clip.Time + (clip.Duration || 0)).toFixed(3)}
                  />
                </div>
              </div>
            </Section>

            {category === 'hit' && selected.side === 'logic' && (
              <HitParams
                file={file}
                clipIndex={selected.index}
                onPatchLogic={onPatchLogic}
              />
            )}

            {category === 'movement' && selected.side === 'logic' && (
              <MovementParams
                clip={clip}
                clipRef={selected}
                onPatchClip={onPatchClip}
              />
            )}

            {(category === 'vfx' ||
              category === 'audio' ||
              category === 'animation' ||
              category === 'camera') && (
              <Section title="表现提示">
                <p className="hint">
                  表现轨只改时刻与 Key/Param；模块资源名写在 Param。时间调度由 Timeline
                  负责，不改变技能 JSON Schema。
                </p>
              </Section>
            )}

            <details className="inspect-advanced">
              <summary>条件触发（预留）</summary>
              <p className="hint">
                第一版保留字段位：后续可挂「命中时 / 未命中时 / 状态旗标」等条件，不恢复节点图。
              </p>
              <div className="field-grid">
                <div className="field full">
                  <label>执行条件</label>
                  <select disabled defaultValue="none">
                    <option value="none">无条件执行</option>
                    <option value="onHit">命中目标时</option>
                    <option value="onMiss">未命中时</option>
                  </select>
                </div>
              </div>
            </details>
          </>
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

function HitParams({
  file,
  clipIndex,
  onPatchLogic,
}: {
  file: SkillConfigFile
  clipIndex: number
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const shapes = file.Logic.Clips[clipIndex]?.Hit?.ShapeHits ?? []
  if (!shapes.length) {
    return (
      <Section title="判定参数">
        <p className="hint">此 Hit Clip 尚无 ShapeHits。</p>
      </Section>
    )
  }

  function patchShape(
    shapeIndex: number,
    mutator: (s: SkillShapeHitPayload) => SkillShapeHitPayload,
  ) {
    onPatchLogic({
      Clips: updateHitClip(file, clipIndex, (hit) => {
        const list = [...(hit.ShapeHits ?? [])]
        list[shapeIndex] = mutator(list[shapeIndex])
        return { ...hit, ShapeHits: list }
      }),
    })
  }

  return (
    <>
      {shapes.map((shape, shapeIndex) => (
        <Section
          key={shapeIndex}
          title={`判定体 ${shapeIndex + 1}${shape.Name ? ` · ${shape.Name}` : ''}`}
        >
          <div className="field-grid">
            <div className="field full">
              <label>名称</label>
              <input
                value={shape.Name ?? ''}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({ ...s, Name: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>形状</label>
              <select
                value={shape.Shape?.ShapeType ?? 0}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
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
                  patchShape(shapeIndex, (s) => ({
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
            <div className="field">
              <label>宽</label>
              <input
                type="number"
                step="0.1"
                value={shape.Shape?.SizeX ?? 0}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
                    ...s,
                    Shape: { ...s.Shape!, SizeX: Number(e.target.value) },
                  }))
                }
              />
            </div>
            <div className="field">
              <label>高</label>
              <input
                type="number"
                step="0.1"
                value={shape.Shape?.SizeY ?? 0}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
                    ...s,
                    Shape: { ...s.Shape!, SizeY: Number(e.target.value) },
                  }))
                }
              />
            </div>
            <div className="field">
              <label>伤害</label>
              <input
                type="number"
                value={shape.Effect?.Damage?.BaseDamage ?? 0}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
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
                  patchShape(shapeIndex, (s) => ({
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
      ))}
    </>
  )
}

function MovementParams({
  clip,
  clipRef,
  onPatchClip,
}: {
  clip: SkillClip
  clipRef: ClipRef
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}) {
  return (
    <Section title="位移参数">
      <div className="field-grid">
        <div className="field">
          <label>距离</label>
          <input
            type="number"
            step="0.1"
            value={clip.Motion?.Distance ?? 0}
            onChange={(e) =>
              onPatchClip(clipRef, {
                Motion: {
                  MotionType: clip.Motion?.MotionType ?? 1,
                  Distance: Number(e.target.value),
                  TargetType: clip.Motion?.TargetType ?? 1,
                  CollisionPolicy: clip.Motion?.CollisionPolicy ?? 0,
                },
              })
            }
          />
        </div>
        <div className="field">
          <label>MotionType</label>
          <input
            type="number"
            value={clip.Motion?.MotionType ?? 1}
            onChange={(e) =>
              onPatchClip(clipRef, {
                Motion: {
                  MotionType: Number(e.target.value),
                  Distance: clip.Motion?.Distance ?? 0,
                  TargetType: clip.Motion?.TargetType ?? 1,
                  CollisionPolicy: clip.Motion?.CollisionPolicy ?? 0,
                },
              })
            }
          />
        </div>
      </div>
    </Section>
  )
}
