import type { SkillConfigFile } from '../types/skill'
import { SKILL_TYPE_LABELS, TARGET_TYPE_LABELS } from '../types/skill'

interface Props {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}

/** 技能固定配置表单（嵌在右侧属性检查器内） */
export function SkillSettings({ file, onPatchLogic }: Props) {
  const logic = file.Logic

  return (
    <div className="skill-settings-panel">
      <section className="inspect-section">
        <h4>技能信息</h4>
        <div className="field-grid">
          <div className="field">
            <label>名称</label>
            <input
              value={logic.Name}
              onChange={(e) => onPatchLogic({ Name: e.target.value })}
            />
          </div>
          <div className="field">
            <label>SkillId</label>
            <input value={logic.SkillId} readOnly />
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
        </div>
      </section>

      <section className="inspect-section">
        <h4>目标选择</h4>
        <div className="field-grid">
          <div className="field full">
            <label>瞄准方式</label>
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
      </section>

      <section className="inspect-section">
        <h4>施放规则</h4>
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
            <label>耗蓝</label>
            <input
              type="number"
              value={logic.CostMana}
              onChange={(e) =>
                onPatchLogic({ CostMana: Number(e.target.value) })
              }
            />
          </div>
          <div className="field">
            <label>眩晕时</label>
            <select
              value={logic.CanCastInStun ? 1 : 0}
              onChange={(e) =>
                onPatchLogic({ CanCastInStun: Number(e.target.value) === 1 })
              }
            >
              <option value={0}>不可放</option>
              <option value={1}>可放</option>
            </select>
          </div>
        </div>
      </section>
    </div>
  )
}
