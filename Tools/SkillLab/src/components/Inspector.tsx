import type { SkillClip, SkillConfigFile } from '../types/skill'
import {
  SKILL_TYPE_LABELS,
  TARGET_TYPE_LABELS,
  TRACK_META,
} from '../types/skill'
import type { ClipRef } from './TimelineEditor'

interface Props {
  file: SkillConfigFile
  selected: ClipRef | null
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}

export function Inspector({ file, selected, onPatchLogic, onPatchClip }: Props) {
  const logic = file.Logic
  const clip =
    selected == null
      ? null
      : selected.side === 'logic'
        ? logic.Clips[selected.index]
        : file.Presentation.Clips[selected.index]

  return (
    <aside className="panel inspector">
      <div className="panel-title">
        <span>属性</span>
        <span className="pill">{logic.SkillId}</span>
      </div>
      <div className="panel-body">
        <section className="inspector-section">
          <h3>技能头</h3>
          <div className="field-grid">
            <div className="field full">
              <label>名称</label>
              <input
                value={logic.Name}
                onChange={(e) => onPatchLogic({ Name: e.target.value })}
              />
            </div>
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
              <label>瞄准</label>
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
              <label>冷却</label>
              <input
                type="number"
                step="0.1"
                value={logic.Cooldown}
                onChange={(e) =>
                  onPatchLogic({ Cooldown: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>蓝耗</label>
              <input
                type="number"
                value={logic.CostMana}
                onChange={(e) =>
                  onPatchLogic({ CostMana: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>基础伤害</label>
              <input
                type="number"
                value={logic.Damage}
                onChange={(e) =>
                  onPatchLogic({ Damage: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </section>

        <section className="inspector-section">
          <h3>选中 Clip</h3>
          {!clip || !selected ? (
            <div className="empty" style={{ padding: 0 }}>
              在时间轴上点选一条 Clip
            </div>
          ) : (
            <div className="field-grid">
              <div className="field">
                <label>轨道</label>
                <input
                  value={TRACK_META[clip.Track]?.label ?? clip.Track}
                  readOnly
                />
              </div>
              <div className="field">
                <label>侧</label>
                <input value={selected.side} readOnly />
              </div>
              <div className="field">
                <label>Key</label>
                <input
                  value={clip.Key}
                  onChange={(e) => onPatchClip(selected, { Key: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Param</label>
                <input
                  value={clip.Param}
                  onChange={(e) =>
                    onPatchClip(selected, { Param: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Time</label>
                <input
                  type="number"
                  step="0.01"
                  value={clip.Time}
                  onChange={(e) =>
                    onPatchClip(selected, { Time: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>Duration</label>
                <input
                  type="number"
                  step="0.01"
                  value={clip.Duration}
                  onChange={(e) =>
                    onPatchClip(selected, { Duration: Number(e.target.value) })
                  }
                />
              </div>
              {clip.Motion && (
                <div className="field full">
                  <label>Motion</label>
                  <div className="kv">
                    <span>类型</span>
                    <b>{clip.Motion.MotionType}</b>
                  </div>
                  <div className="kv">
                    <span>距离</span>
                    <b>{clip.Motion.Distance}</b>
                  </div>
                </div>
              )}
              {clip.Hit && (
                <div className="field full">
                  <label>Hit 摘要</label>
                  <div className="kv">
                    <span>形状</span>
                    <b>{clip.Hit.ShapeHits?.length ?? 0}</b>
                  </div>
                  <div className="kv">
                    <span>弹道</span>
                    <b>{clip.Hit.ProjectileSpawns?.length ?? 0}</b>
                  </div>
                  <div className="kv">
                    <span>区域</span>
                    <b>{clip.Hit.AreaSpawns?.length ?? 0}</b>
                  </div>
                  <div className="kv">
                    <span>AttackType</span>
                    <b>{clip.Hit.AttackType || '—'}</b>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="inspector-section">
          <h3>统计</h3>
          <div className="kv">
            <span>Logic Clips</span>
            <b>{logic.Clips.length}</b>
          </div>
          <div className="kv">
            <span>Presentation Clips</span>
            <b>{file.Presentation?.Clips?.length ?? 0}</b>
          </div>
        </section>
      </div>
    </aside>
  )
}
