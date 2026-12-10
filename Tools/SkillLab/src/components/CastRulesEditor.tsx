import type { SkillConfigFile } from '../types/skill'
import { SKILL_TYPE_LABELS } from '../types/skill'

interface Props {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}

export function CastRulesEditor({ file, onPatchLogic }: Props) {
  const logic = file.Logic
  const phaseClips = (logic.Clips ?? []).filter(
    (c) =>
      c.Track === 10 &&
      ['Windup', 'ChannelStart', 'ChannelEnd', 'ChargeStart', 'ChargeRelease', 'Recovery', 'End'].includes(
        c.Key,
      ),
  )

  return (
    <section className="inspector-section">
      <h3>施放规则</h3>
      <p className="hint">
        控制技能怎么放出去：类型、资源、限制。前摇/收招时刻仍由时间轴 Phase Clip 决定，下面可看到摘要。
      </p>

      <h3>基础</h3>
      <div className="field-grid">
        <div className="field">
          <label>施放类型</label>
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
          <label>是否普攻</label>
          <select
            value={logic.IsAutoAttack ? 1 : 0}
            onChange={(e) =>
              onPatchLogic({ IsAutoAttack: Number(e.target.value) === 1 })
            }
          >
            <option value={0}>否</option>
            <option value={1}>是</option>
          </select>
        </div>
        <div className="field">
          <label>冷却（秒）</label>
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
            onChange={(e) => onPatchLogic({ Damage: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>眩晕中可放</label>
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
        <div className="field">
          <label>施法朝向目标</label>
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

      <h3>阶段摘要（来自时间轴）</h3>
      {phaseClips.length === 0 ? (
        <div className="empty" style={{ padding: 0 }}>
          暂无 Windup / Recovery 等阶段 Clip，可在时间轴添加。
        </div>
      ) : (
        <ul className="detail-list">
          {phaseClips.map((c, i) => (
            <li key={`${c.Key}-${i}`}>
              {c.Key} @ {c.Time.toFixed(2)}s · 持续 {c.Duration}s
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
