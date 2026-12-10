import type { SkillConfigFile } from '../types/skill'
import { SKILL_TYPE_LABELS, TARGET_TYPE_LABELS } from '../types/skill'

interface Props {
  file: SkillConfigFile
  collapsed: boolean
  onToggle: () => void
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}

export function SkillSettings({
  file,
  collapsed,
  onToggle,
  onPatchLogic,
}: Props) {
  const logic = file.Logic

  return (
    <section className={`skill-settings${collapsed ? ' collapsed' : ''}`}>
      <button type="button" className="skill-settings-toggle" onClick={onToggle}>
        <span>技能基础配置</span>
        <span className="pill">
          {TARGET_TYPE_LABELS[logic.AllowedTargets] ?? logic.AllowedTargets} ·{' '}
          {SKILL_TYPE_LABELS[logic.Type] ?? logic.Type} · CD {logic.Cooldown}s
        </span>
        <span className="skill-settings-chevron">{collapsed ? '▸' : '▾'}</span>
      </button>

      {!collapsed && (
        <div className="skill-settings-body">
          <div className="settings-block">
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
                  onChange={(e) =>
                    onPatchLogic({ Damage: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>是否普攻</label>
                <select
                  value={logic.IsAutoAttack ? 1 : 0}
                  onChange={(e) =>
                    onPatchLogic({
                      IsAutoAttack: Number(e.target.value) === 1,
                    })
                  }
                >
                  <option value={0}>否</option>
                  <option value={1}>是</option>
                </select>
              </div>
            </div>
          </div>

          <div className="settings-block">
            <h4>目标选择</h4>
            <div className="field-grid">
              <div className="field">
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
          </div>

          <div className="settings-block">
            <h4>施放规则</h4>
            <div className="field-grid">
              <div className="field">
                <label>施放类型</label>
                <select
                  value={logic.Type}
                  onChange={(e) =>
                    onPatchLogic({ Type: Number(e.target.value) })
                  }
                >
                  {Object.entries(SKILL_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>冷却时间</label>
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
                <label>资源消耗（蓝）</label>
                <input
                  type="number"
                  value={logic.CostMana}
                  onChange={(e) =>
                    onPatchLogic({ CostMana: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>打断 / 眩晕可放</label>
                <select
                  value={logic.CanCastInStun ? 1 : 0}
                  onChange={(e) =>
                    onPatchLogic({
                      CanCastInStun: Number(e.target.value) === 1,
                    })
                  }
                >
                  <option value={0}>眩晕不可放</option>
                  <option value={1}>眩晕可放</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
