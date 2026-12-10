import type { ReactNode } from 'react'
import { projectileCatalog, type ProjectileListItem } from '../data/projectiles'
import {
  categorizeClip,
  clipCategoryLabel,
  clipEditKind,
  clipEditKindLabel,
  resolveClip,
} from '../lib/clipKinds'
import {
  defaultAreaSpawn,
  defaultProjectileSpawn,
  defaultShapeHit,
  updateHitClip,
} from '../lib/skillMutations'
import type {
  ClipRef,
  SkillAreaPayload,
  SkillClip,
  SkillConfigFile,
  SkillHitPayload,
  SkillShapeHitPayload,
} from '../types/skill'
import { SHAPE_TYPE_LABELS } from '../types/skill'

interface BodyProps {
  file: SkillConfigFile
  selected: ClipRef | null
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  projectileItems?: ProjectileListItem[]
  onOpenProjectile?: (projectileId: number) => void
}

/** Clip 属性表单本体（嵌在 PropertyDock 的 Clip 页签内） */
export function ClipInspectorBody({
  file,
  selected,
  onPatchClip,
  onPatchLogic,
  projectileItems,
  onOpenProjectile,
}: BodyProps) {
  const clip = selected ? resolveClip(file, selected) : null
  const category = clip && selected ? categorizeClip(clip, selected.side) : null
  const editKind = clip && selected ? clipEditKind(clip, selected.side) : null

  if (!clip || !selected) {
    return (
      <div className="empty-soft">
        在时间轴选中 Clip 后，在此编辑时间与执行参数。也可切到「技能配置」改目标/冷却等固定项。
      </div>
    )
  }

  return (
    <>
      <div className="clip-inspect-title">
        <div className="inspector-dock-title">
          {clip.Key || 'Clip'}
          {clip.Param ? ` · ${clip.Param}` : ''}
        </div>
        {category && editKind && (
          <div className="inspector-badges" style={{ marginTop: 6 }}>
            <span className="badge">{clipCategoryLabel(category)}</span>
            <span className="badge accent">{clipEditKindLabel(editKind)}</span>
          </div>
        )}
      </div>

      <Section title="基础信息">
        <div className="field-grid">
          <div className="field">
            <label>Key</label>
            <input
              value={clip.Key}
              onChange={(e) => onPatchClip(selected, { Key: e.target.value })}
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
                onPatchClip(selected, { Duration: Number(e.target.value) })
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
          projectileItems={projectileItems ?? projectileCatalog}
          onOpenProjectile={onOpenProjectile}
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
  projectileItems,
  onOpenProjectile,
}: {
  file: SkillConfigFile
  clipIndex: number
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  projectileItems: ProjectileListItem[]
  onOpenProjectile?: (projectileId: number) => void
}) {
  const hit = file.Logic.Clips[clipIndex]?.Hit
  const shapes = hit?.ShapeHits ?? []
  const areas = hit?.AreaSpawns ?? []
  const projectiles = hit?.ProjectileSpawns ?? []
  const defaultProjectileId = projectileItems[0]?.id ?? 0

  function patchHit(mutator: (h: SkillHitPayload) => SkillHitPayload) {
    onPatchLogic({
      Clips: updateHitClip(file, clipIndex, mutator),
    })
  }

  function patchShape(
    shapeIndex: number,
    mutator: (s: SkillShapeHitPayload) => SkillShapeHitPayload,
  ) {
    patchHit((h) => {
      const list = [...(h.ShapeHits ?? [])]
      list[shapeIndex] = mutator(list[shapeIndex])
      return { ...h, ShapeHits: list }
    })
  }

  function patchArea(
    areaIndex: number,
    mutator: (a: SkillAreaPayload) => SkillAreaPayload,
  ) {
    patchHit((h) => {
      const list = [...(h.AreaSpawns ?? [])]
      list[areaIndex] = mutator(list[areaIndex])
      return { ...h, AreaSpawns: list }
    })
  }

  return (
    <>
      <Section title="判定内容">
        <p className="hint">
          同一 Hit Clip 可挂多个判定体、区域与弹道。预览会按时间轴时刻一并结算。
        </p>
        <div className="hit-add-row">
          <button
            type="button"
            className="primary"
            onClick={() =>
              patchHit((h) => ({
                ...h,
                ShapeHits: [...(h.ShapeHits ?? []), defaultShapeHit()],
              }))
            }
          >
            + 判定体
          </button>
          <button
            type="button"
            onClick={() =>
              patchHit((h) => ({
                ...h,
                AreaSpawns: [...(h.AreaSpawns ?? []), defaultAreaSpawn()],
              }))
            }
          >
            + 区域
          </button>
          <button
            type="button"
            onClick={() =>
              patchHit((h) => ({
                ...h,
                ProjectileSpawns: [
                  ...(h.ProjectileSpawns ?? []),
                  defaultProjectileSpawn(defaultProjectileId),
                ],
              }))
            }
          >
            + 弹道
          </button>
        </div>
        <div className="hit-summary-line">
          判定体 {shapes.length} · 区域 {areas.length} · 弹道 {projectiles.length}
        </div>
      </Section>

      {shapes.length === 0 && areas.length === 0 && projectiles.length === 0 && (
        <Section title="空判定">
          <p className="hint">还没有内容，请用上方按钮添加判定体或区域。</p>
        </Section>
      )}

      {shapes.map((shape, shapeIndex) => (
        <Section
          key={`shape-${shapeIndex}`}
          title={`判定体 ${shapeIndex + 1}${shape.Name ? ` · ${shape.Name}` : ''}`}
        >
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="hint">ShapeHits[{shapeIndex}]</span>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                patchHit((h) => ({
                  ...h,
                  ShapeHits: (h.ShapeHits ?? []).filter((_, i) => i !== shapeIndex),
                }))
              }
            >
              删除判定体
            </button>
          </div>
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
                    Shape: {
                      ...(s.Shape ?? {
                        ShapeType: 0,
                        SizeX: 2,
                        SizeY: 1.5,
                        SizeZ: 0,
                        OffsetX: 0,
                        OffsetY: 0,
                        OffsetZ: 0.5,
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
              <label>最大目标数</label>
              <input
                type="number"
                min={1}
                value={shape.Anchor?.MaxTargetCount ?? 1}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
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
              <label>纵深 SizeX（盒长/半径）</label>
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
              <label>宽度 SizeY（盒宽/扇角°）</label>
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
              <label>前向偏移 OffsetZ</label>
              <input
                type="number"
                step="0.1"
                value={shape.Shape?.OffsetZ ?? 0}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
                    ...s,
                    Shape: { ...s.Shape!, OffsetZ: Number(e.target.value) },
                  }))
                }
              />
            </div>
            <div className="field">
              <label>侧向偏移 OffsetX</label>
              <input
                type="number"
                step="0.1"
                value={shape.Shape?.OffsetX ?? 0}
                onChange={(e) =>
                  patchShape(shapeIndex, (s) => ({
                    ...s,
                    Shape: { ...s.Shape!, OffsetX: Number(e.target.value) },
                  }))
                }
              />
            </div>
            <p className="hint" style={{ gridColumn: '1 / -1' }}>
              盒子从锚点沿朝向往前铺 [0→SizeX]，不是围着脚底居中。OffsetZ=0
              时贴着施法者往前伸。
            </p>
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

      {areas.map((area, areaIndex) => (
        <Section
          key={`area-${areaIndex}`}
          title={`区域 ${areaIndex + 1}${area.Name ? ` · ${area.Name}` : ''}`}
        >
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="hint">AreaSpawns[{areaIndex}]</span>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                patchHit((h) => ({
                  ...h,
                  AreaSpawns: (h.AreaSpawns ?? []).filter((_, i) => i !== areaIndex),
                }))
              }
            >
              删除区域
            </button>
          </div>
          <div className="field-grid">
            <div className="field full">
              <label>名称</label>
              <input
                value={area.Name ?? ''}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({ ...a, Name: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>持续</label>
              <input
                type="number"
                step="0.1"
                value={area.Duration ?? 0}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    Duration: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Tick 间隔</label>
              <input
                type="number"
                step="0.05"
                value={area.TickInterval ?? 0}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    TickInterval: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div className="field">
              <label>形状</label>
              <select
                value={area.Shape?.ShapeType ?? 1}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    Shape: {
                      ShapeType: Number(e.target.value),
                      SizeX: a.Shape?.SizeX ?? 2,
                      SizeY: a.Shape?.SizeY ?? 2,
                      SizeZ: a.Shape?.SizeZ ?? 0,
                      OffsetX: a.Shape?.OffsetX ?? 0,
                      OffsetY: a.Shape?.OffsetY ?? 0,
                      OffsetZ: a.Shape?.OffsetZ ?? 0,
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
            </div>
            <div className="field">
              <label>半径 / 宽</label>
              <input
                type="number"
                step="0.1"
                value={area.Shape?.SizeX ?? 0}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    Shape: {
                      ShapeType: a.Shape?.ShapeType ?? 1,
                      SizeX: Number(e.target.value),
                      SizeY: a.Shape?.SizeY ?? 2,
                      SizeZ: a.Shape?.SizeZ ?? 0,
                      OffsetX: a.Shape?.OffsetX ?? 0,
                      OffsetY: a.Shape?.OffsetY ?? 0,
                      OffsetZ: a.Shape?.OffsetZ ?? 0,
                    },
                  }))
                }
              />
            </div>
            <div className="field">
              <label>阵营</label>
              <select
                value={area.Anchor?.Relation ?? 2}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    Anchor: {
                      ...(a.Anchor ?? {
                        SelectorType: 2,
                        Relation: 2,
                        SearchRadius: 0,
                        MaxTargetCount: 99,
                        PositionOffsetX: 0,
                        PositionOffsetY: 0,
                        PositionOffsetZ: 0,
                        RotationOffsetX: 0,
                        RotationOffsetY: 0,
                        RotationOffsetZ: 0,
                      }),
                      Relation: Number(e.target.value),
                    },
                  }))
                }
              >
                <option value={0}>自身</option>
                <option value={1}>友军</option>
                <option value={2}>敌军</option>
              </select>
            </div>
            <div className="field">
              <label>Tick 伤害</label>
              <input
                type="number"
                value={area.TickEffect?.Damage?.BaseDamage ?? 0}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    TickEffect: {
                      ...a.TickEffect,
                      Damage: {
                        BaseDamage: Number(e.target.value),
                        Coefficient: a.TickEffect?.Damage?.Coefficient ?? 1,
                        DamageType: a.TickEffect?.Damage?.DamageType ?? 0,
                      },
                    },
                  }))
                }
              />
            </div>
            <div className="field">
              <label>替换同名</label>
              <select
                value={area.ReplaceSame ? 1 : 0}
                onChange={(e) =>
                  patchArea(areaIndex, (a) => ({
                    ...a,
                    ReplaceSame: Number(e.target.value) === 1,
                  }))
                }
              >
                <option value={1}>是</option>
                <option value={0}>否</option>
              </select>
            </div>
          </div>
        </Section>
      ))}

      {projectiles.map((spawn, spawnIndex) => (
        <Section
          key={`proj-${spawnIndex}`}
          title={`弹道 ${spawnIndex + 1} · #${spawn.ProjectileId}`}
        >
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="hint">ProjectileSpawns[{spawnIndex}]</span>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                patchHit((h) => ({
                  ...h,
                  ProjectileSpawns: (h.ProjectileSpawns ?? []).filter(
                    (_, i) => i !== spawnIndex,
                  ),
                }))
              }
            >
              删除弹道
            </button>
          </div>
          <div className="field-grid">
            <div className="field full">
              <label>投射物</label>
              <select
                value={spawn.ProjectileId}
                onChange={(e) =>
                  patchHit((h) => {
                    const list = [...(h.ProjectileSpawns ?? [])]
                    list[spawnIndex] = {
                      ...list[spawnIndex],
                      ProjectileId: Number(e.target.value),
                    }
                    return { ...h, ProjectileSpawns: list }
                  })
                }
              >
                {projectileItems.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.name}
                  </option>
                ))}
                {!projectileItems.some((p) => p.id === spawn.ProjectileId) && (
                  <option value={spawn.ProjectileId}>
                    {spawn.ProjectileId} ·（未在表中）
                  </option>
                )}
              </select>
            </div>
          </div>
          {onOpenProjectile && (
            <button
              type="button"
              style={{ marginTop: 8 }}
              disabled={!projectileItems.some((p) => p.id === spawn.ProjectileId)}
              onClick={() => onOpenProjectile(spawn.ProjectileId)}
            >
              编辑子弹
            </button>
          )}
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
