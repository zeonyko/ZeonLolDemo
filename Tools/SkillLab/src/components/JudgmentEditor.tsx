import {
  defaultShapeHit,
  ensureHitClipIndex,
  listShapeHits,
  updateHitClip,
} from '../lib/skillMutations'
import type { SkillConfigFile, SkillShapeHitPayload } from '../types/skill'
import { SHAPE_TYPE_LABELS } from '../types/skill'

interface Props {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}

const RELATION = [
  { v: 0, l: '自身' },
  { v: 1, l: '友军' },
  { v: 2, l: '敌军' },
]

export function JudgmentEditor({ file, onPatchLogic }: Props) {
  const rows = listShapeHits(file)

  function patchShape(
    clipIndex: number,
    shapeIndex: number,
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

  function addShape() {
    const { clips, index } = ensureHitClipIndex(file)
    const withHit = clips.map((c, i) => {
      if (i !== index) return c
      const hit = {
        AttackType: c.Hit?.AttackType ?? '',
        CasterFeedbackType: c.Hit?.CasterFeedbackType ?? '',
        ShapeHits: [...(c.Hit?.ShapeHits ?? []), defaultShapeHit()],
        ProjectileSpawns: [...(c.Hit?.ProjectileSpawns ?? [])],
        AreaSpawns: [...(c.Hit?.AreaSpawns ?? [])],
        CasterBuffs: [...(c.Hit?.CasterBuffs ?? [])],
        Heal: c.Hit?.Heal ?? 0,
      }
      return { ...c, Hit: hit, Key: c.Key || 'Hit', Track: 10 }
    })
    onPatchLogic({ Clips: withHit })
  }

  function removeShape(clipIndex: number, shapeIndex: number) {
    onPatchLogic({
      Clips: updateHitClip(file, clipIndex, (hit) => ({
        ...hit,
        ShapeHits: (hit.ShapeHits ?? []).filter((_, i) => i !== shapeIndex),
      })),
    })
  }

  return (
    <section className="inspector-section">
      <div className="row-between">
        <h3>判定（碰撞 / 形状命中）</h3>
        <button type="button" className="primary" onClick={addShape}>
          添加判定体
        </button>
      </div>
      <p className="hint">
        编辑 ShapeHits：形状、尺寸、阵营、人数、伤害与击退。这是近战/闪现类技能的核心结算。
      </p>

      {rows.length === 0 ? (
        <div className="empty" style={{ padding: 0 }}>
          还没有判定体。点「添加判定体」创建，或先在时间轴放一个 Hit Clip。
        </div>
      ) : (
        rows.map((row) => {
          const s = row.shape
          const dmg = s.Effect?.Damage
          return (
            <div
              className="module-card"
              key={`${row.clipIndex}-${row.shapeIndex}`}
            >
              <div className="row-between">
                <strong>
                  {s.Name || '判定'} · @{row.time.toFixed(2)}s
                </strong>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => removeShape(row.clipIndex, row.shapeIndex)}
                >
                  删除
                </button>
              </div>

              <div className="field-grid">
                <div className="field full">
                  <label>名称</label>
                  <input
                    value={s.Name ?? ''}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Name: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>形状</label>
                  <select
                    value={s.Shape?.ShapeType ?? 0}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Shape: {
                          ...sh.Shape,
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
                    value={s.Anchor?.Relation ?? 2}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Anchor: {
                          ...sh.Anchor,
                          Relation: Number(e.target.value),
                        },
                      }))
                    }
                  >
                    {RELATION.map((r) => (
                      <option key={r.v} value={r.v}>
                        {r.l}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>SizeX</label>
                  <input
                    type="number"
                    step="0.1"
                    value={s.Shape?.SizeX ?? 0}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Shape: { ...sh.Shape, SizeX: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>SizeY</label>
                  <input
                    type="number"
                    step="0.1"
                    value={s.Shape?.SizeY ?? 0}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Shape: { ...sh.Shape, SizeY: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>前向偏移 OffsetZ</label>
                  <input
                    type="number"
                    step="0.1"
                    value={s.Shape?.OffsetZ ?? 0}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Shape: { ...sh.Shape, OffsetZ: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>最大目标数</label>
                  <input
                    type="number"
                    min={1}
                    value={s.Anchor?.MaxTargetCount ?? 1}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Anchor: {
                          ...sh.Anchor,
                          MaxTargetCount: Math.max(
                            1,
                            Number(e.target.value) || 1,
                          ),
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>伤害基数</label>
                  <input
                    type="number"
                    value={dmg?.BaseDamage ?? 0}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Effect: {
                          ...sh.Effect,
                          Damage: {
                            BaseDamage: Number(e.target.value),
                            Coefficient: sh.Effect?.Damage?.Coefficient ?? 1,
                            DamageType: sh.Effect?.Damage?.DamageType ?? 0,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>伤害系数</label>
                  <input
                    type="number"
                    step="0.05"
                    value={dmg?.Coefficient ?? 1}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Effect: {
                          ...sh.Effect,
                          Damage: {
                            BaseDamage: sh.Effect?.Damage?.BaseDamage ?? 0,
                            Coefficient: Number(e.target.value),
                            DamageType: sh.Effect?.Damage?.DamageType ?? 0,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>击退距离</label>
                  <input
                    type="number"
                    step="0.1"
                    value={s.Effect?.KnockbackDistance ?? 0}
                    onChange={(e) =>
                      patchShape(row.clipIndex, row.shapeIndex, (sh) => ({
                        ...sh,
                        Effect: {
                          ...sh.Effect,
                          KnockbackDistance: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
              </div>
              <p className="hint">
                基数为 0 时用技能头基础伤害 × 系数。目标筛选更细的选项在「目标」模块。
              </p>
            </div>
          )
        })
      )}
    </section>
  )
}
