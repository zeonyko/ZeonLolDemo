import type {
  BuffApplySpec,
  SkillClip,
  SkillConfigFile,
  SkillShapeHitPayload,
  TargetSelectorData,
} from '../types/skill'
import { TARGET_TYPE_LABELS } from '../types/skill'
import type { ClipRef } from '../types/skill'

const SELECTOR_LABELS: Record<number, string> = {
  0: '施法者自身锚点',
  1: '半径内动态搜人',
  2: '固定世界落点',
  3: '友方最低血优先',
}

const RELATION_LABELS: Record<number, string> = {
  0: '自身',
  1: '友军',
  2: '敌军',
}

/** SkillEffectFlags 位标志，用于「有条件才上 Buff」 */
const STATUS_FLAGS: Array<{ bit: number; label: string }> = [
  { bit: 1 << 0, label: '禁足 Root' },
  { bit: 1 << 1, label: '眩晕 Stun' },
  { bit: 1 << 2, label: '沉默 Silence' },
  { bit: 1 << 3, label: '减速 Slow' },
  { bit: 1 << 4, label: '缴械 Disarm' },
  { bit: 1 << 5, label: '击飞 Airborne' },
]

interface HitTargetRow {
  clipIndex: number
  shapeIndex: number
  name: string
  time: number
  anchor: TargetSelectorData
  buffs: BuffApplySpec[]
}

interface Props {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}

function collectHitTargets(file: SkillConfigFile): HitTargetRow[] {
  const rows: HitTargetRow[] = []
  file.Logic.Clips.forEach((clip, clipIndex) => {
    ;(clip.Hit?.ShapeHits ?? []).forEach((shape, shapeIndex) => {
      rows.push({
        clipIndex,
        shapeIndex,
        name: shape.Name || `判定 ${shapeIndex + 1}`,
        time: clip.Time,
        anchor: {
          SelectorType: shape.Anchor?.SelectorType ?? 0,
          Relation: shape.Anchor?.Relation ?? 2,
          SearchRadius: shape.Anchor?.SearchRadius ?? 0,
          MaxTargetCount: shape.Anchor?.MaxTargetCount ?? 1,
          PositionOffsetX: shape.Anchor?.PositionOffsetX ?? 0,
          PositionOffsetY: shape.Anchor?.PositionOffsetY ?? 0,
          PositionOffsetZ: shape.Anchor?.PositionOffsetZ ?? 0,
          RotationOffsetX: shape.Anchor?.RotationOffsetX ?? 0,
          RotationOffsetY: shape.Anchor?.RotationOffsetY ?? 0,
          RotationOffsetZ: shape.Anchor?.RotationOffsetZ ?? 0,
        },
        buffs: shape.Effect?.TargetBuffs ?? [],
      })
    })
  })
  return rows
}

function mapShapeAnchor(
  clips: SkillClip[],
  clipIndex: number,
  shapeIndex: number,
  anchorPatch: Partial<TargetSelectorData>,
): SkillClip[] {
  return clips.map((clip, i) => {
    if (i !== clipIndex || !clip.Hit?.ShapeHits?.[shapeIndex]) return clip
    const shapes = clip.Hit.ShapeHits.map((shape, si) => {
      if (si !== shapeIndex) return shape
      const next: SkillShapeHitPayload = {
        ...shape,
        Anchor: { ...shape.Anchor, ...anchorPatch },
      }
      return next
    })
    return { ...clip, Hit: { ...clip.Hit, ShapeHits: shapes } }
  })
}

function mapShapeBuff(
  clips: SkillClip[],
  clipIndex: number,
  shapeIndex: number,
  buffIndex: number,
  buffPatch: Partial<BuffApplySpec>,
): SkillClip[] {
  return clips.map((clip, i) => {
    if (i !== clipIndex || !clip.Hit?.ShapeHits?.[shapeIndex]?.Effect) return clip
    const shapes = clip.Hit.ShapeHits.map((shape, si) => {
      if (si !== shapeIndex || !shape.Effect) return shape
      const buffs = (shape.Effect.TargetBuffs ?? []).map((b, bi) =>
        bi === buffIndex ? { ...b, ...buffPatch } : b,
      )
      return {
        ...shape,
        Effect: { ...shape.Effect, TargetBuffs: buffs },
      }
    })
    return { ...clip, Hit: { ...clip.Hit, ShapeHits: shapes } }
  })
}

export function TargetEditor({ file, onPatchLogic }: Props) {
  const logic = file.Logic
  const rows = collectHitTargets(file)

  function patchAllAnchors(anchorPatch: Partial<TargetSelectorData>) {
    let clips = logic.Clips
    for (const row of rows) {
      clips = mapShapeAnchor(clips, row.clipIndex, row.shapeIndex, anchorPatch)
    }
    return clips
  }

  function applyPreset(kind: 'single' | 'multi' | 'dynamic' | 'allyLowHp') {
    if (kind === 'single') {
      onPatchLogic({
        AllowedTargets: 1,
        Clips: patchAllAnchors({
          SelectorType: 0,
          Relation: 2,
          MaxTargetCount: 1,
          SearchRadius: 0,
        }),
      })
      return
    }
    if (kind === 'multi') {
      onPatchLogic({
        AllowedTargets: 3,
        Clips: patchAllAnchors({
          SelectorType: 0,
          Relation: 2,
          MaxTargetCount: 5,
          SearchRadius: 0,
        }),
      })
      return
    }
    if (kind === 'dynamic') {
      onPatchLogic({
        AllowedTargets: 3,
        Clips: patchAllAnchors({
          SelectorType: 1,
          Relation: 2,
          MaxTargetCount: 5,
          SearchRadius: Math.max(logic.CastRange || 3, 3),
        }),
      })
      return
    }
    onPatchLogic({
      AllowedTargets: 0,
      Clips: patchAllAnchors({
        SelectorType: 3,
        Relation: 1,
        MaxTargetCount: 1,
        SearchRadius: Math.max(logic.CastRange || 6, 6),
      }),
    })
  }

  return (
    <section className="inspector-section target-editor">
      <h3>目标选择怎么改</h3>
      <p className="hint">
        分两层：<b>施法瞄准</b>（怎么放技能）和 <b>命中筛选</b>
        （打中谁、打几个）。「有条件」用 Buff 的状态旗标（目标已有某状态才上 Buff）。
      </p>

      <div className="preset-row">
        <span className="preset-label">快捷预设</span>
        <button type="button" onClick={() => applyPreset('single')}>
          锁定单体敌
        </button>
        <button type="button" onClick={() => applyPreset('multi')}>
          方向范围多目标
        </button>
        <button type="button" onClick={() => applyPreset('dynamic')}>
          半径动态搜敌
        </button>
        <button type="button" onClick={() => applyPreset('allyLowHp')}>
          友方最低血
        </button>
      </div>

      <h3>1. 施法瞄准</h3>
      <div className="field-grid">
        <div className="field full">
          <label>AllowedTargets（放技能时瞄什么）</label>
          <select
            value={logic.AllowedTargets}
            onChange={(e) =>
              onPatchLogic({ AllowedTargets: Number(e.target.value) })
            }
          >
            {Object.entries(TARGET_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
                {Number(k) === 1 ? ' — 需锁定一个单位' : ''}
                {Number(k) === 2 ? ' — 点地' : ''}
                {Number(k) === 3 ? ' — 指定方向（常配合范围）' : ''}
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
      <p className="hint">
        暗影突袭默认是「单体」：必须先锁一个人才能放。改成「方向」则不锁人，朝指定方向闪现/挥击。
      </p>

      <h3>2. 命中筛选（碰撞体）</h3>
      {rows.length === 0 ? (
        <div className="empty" style={{ padding: 0 }}>
          还没有 ShapeHits。多目标人数在碰撞体的「最大目标数」上改。
        </div>
      ) : (
        rows.map((row) => (
          <div className="hit-card" key={`${row.clipIndex}-${row.shapeIndex}`}>
            <div className="kv">
              <span>
                {row.name} · @{row.time.toFixed(2)}s
              </span>
              <b>
                Clip #{row.clipIndex}
              </b>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>选择器</label>
                <select
                  value={row.anchor.SelectorType}
                  onChange={(e) =>
                    onPatchLogic({
                      Clips: mapShapeAnchor(
                        logic.Clips,
                        row.clipIndex,
                        row.shapeIndex,
                        { SelectorType: Number(e.target.value) },
                      ),
                    })
                  }
                >
                  {Object.entries(SELECTOR_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>阵营</label>
                <select
                  value={row.anchor.Relation}
                  onChange={(e) =>
                    onPatchLogic({
                      Clips: mapShapeAnchor(
                        logic.Clips,
                        row.clipIndex,
                        row.shapeIndex,
                        { Relation: Number(e.target.value) },
                      ),
                    })
                  }
                >
                  {Object.entries(RELATION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>最大目标数</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={row.anchor.MaxTargetCount}
                  onChange={(e) =>
                    onPatchLogic({
                      Clips: mapShapeAnchor(
                        logic.Clips,
                        row.clipIndex,
                        row.shapeIndex,
                        {
                          MaxTargetCount: Math.max(
                            1,
                            Number(e.target.value) || 1,
                          ),
                        },
                      ),
                    })
                  }
                />
              </div>
              <div className="field">
                <label>搜索半径</label>
                <input
                  type="number"
                  step="0.1"
                  value={row.anchor.SearchRadius}
                  onChange={(e) =>
                    onPatchLogic({
                      Clips: mapShapeAnchor(
                        logic.Clips,
                        row.clipIndex,
                        row.shapeIndex,
                        { SearchRadius: Number(e.target.value) },
                      ),
                    })
                  }
                />
              </div>
            </div>
            <p className="hint">
              单目标：最大目标数 = 1。多目标：加大该值（形状仍要罩住他们）。动态搜人时填搜索半径。
            </p>

            {row.buffs.length > 0 && (
              <>
                <h3 style={{ marginTop: 10 }}>3. 条件 Buff（可选）</h3>
                {row.buffs.map((buff, buffIndex) => (
                  <div
                    className="field full"
                    key={`${buff.BuffId}-${buffIndex}`}
                  >
                    <label>
                      Buff {buff.BuffId} · 仅当目标已有状态时才生效
                    </label>
                    <div className="flag-grid">
                      {STATUS_FLAGS.map((flag) => {
                        const on = (buff.RequireStatusFlags & flag.bit) !== 0
                        return (
                          <label key={flag.bit} className="flag-item">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => {
                                const next = on
                                  ? buff.RequireStatusFlags & ~flag.bit
                                  : buff.RequireStatusFlags | flag.bit
                                onPatchLogic({
                                  Clips: mapShapeBuff(
                                    logic.Clips,
                                    row.clipIndex,
                                    row.shapeIndex,
                                    buffIndex,
                                    { RequireStatusFlags: next },
                                  ),
                                })
                              }}
                            />
                            {flag.label}
                          </label>
                        )
                      })}
                    </div>
                    <div className="hint">
                      全不勾 = 无条件。例如只勾「沉默」：目标已被沉默才上这个 Buff。
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        ))
      )}
    </section>
  )
}
