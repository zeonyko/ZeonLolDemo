import type { ProjectileFile, ProjectileLogic } from '../data/projectiles'
import type { SkillListItem } from '../data/catalog'

interface Props {
  file: ProjectileFile
  dirty: boolean
  usedBy: SkillListItem[]
  fireMode: 'direction' | 'lock'
  onFireModeChange: (mode: 'direction' | 'lock') => void
  onChange: (next: ProjectileFile) => void
  onOpenSkill?: (skillId: number) => void
}

export function ProjectileEditor({
  file,
  dirty,
  usedBy,
  fireMode,
  onFireModeChange,
  onChange,
  onOpenSkill,
}: Props) {
  const logic = file.Logic

  function patchLogic(patch: Partial<ProjectileLogic>) {
    onChange({
      ...file,
      Logic: { ...file.Logic, ...patch },
    })
  }

  function patchPresentation(
    patch: Partial<NonNullable<ProjectileFile['Presentation']>>,
  ) {
    const base = file.Presentation ?? {
      ProjectileId: logic.ProjectileId,
      VfxKey: '',
      VfxColorR: 0.9,
      VfxColorG: 0.9,
      VfxColorB: 1,
      VfxColorA: 1,
      VfxScaleX: 0.5,
      VfxScaleY: 0.5,
      VfxYLift: 1,
    }
    onChange({
      ...file,
      Presentation: { ...base, ...patch, ProjectileId: logic.ProjectileId },
    })
  }

  return (
    <div className="projectile-editor">
      <div className="ide-panel-head">
        <span>
          子弹编辑 · {logic.Name}
          {dirty ? '（未导出）' : ''}
        </span>
        <span className="pill">Projectile_{logic.ProjectileId}.json</span>
      </div>

      <div className="projectile-editor-body">
        <section className="module-card">
          <div className="row-between">
            <h3>试射模式</h3>
            <div className="seg-toggle">
              <button
                type="button"
                className={fireMode === 'direction' ? 'primary' : undefined}
                onClick={() => onFireModeChange('direction')}
              >
                方向飞
              </button>
              <button
                type="button"
                className={fireMode === 'lock' ? 'primary' : undefined}
                onClick={() => onFireModeChange('lock')}
              >
                锁敌飞
              </button>
            </div>
          </div>
          <p className="hint">
            下方场景按此模式试射当前草稿。方向飞沿朝向；锁敌飞追锁定目标。
          </p>
        </section>

        <section className="module-card">
          <h3>基础</h3>
          <div className="field-grid">
            <div className="field">
              <label>ID</label>
              <input type="number" value={logic.ProjectileId} disabled />
            </div>
            <div className="field full">
              <label>名称</label>
              <input
                value={logic.Name}
                onChange={(e) => patchLogic({ Name: e.target.value })}
              />
            </div>
          </div>
        </section>

        <section className="module-card">
          <h3>飞行</h3>
          <div className="field-grid">
            <div className="field">
              <label>速度</label>
              <input
                type="number"
                step="0.5"
                value={logic.Speed}
                onChange={(e) => patchLogic({ Speed: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>宽度</label>
              <input
                type="number"
                step="0.05"
                value={logic.Width}
                onChange={(e) => patchLogic({ Width: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>最大距离</label>
              <input
                type="number"
                step="0.5"
                value={logic.MaxDistance}
                onChange={(e) =>
                  patchLogic({ MaxDistance: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>弹数</label>
              <input
                type="number"
                min={1}
                value={logic.BoltCount}
                onChange={(e) =>
                  patchLogic({
                    BoltCount: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
            <div className="field">
              <label>散射角 °</label>
              <input
                type="number"
                step="1"
                value={logic.SpreadDegrees}
                onChange={(e) =>
                  patchLogic({ SpreadDegrees: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </section>

        <section className="module-card">
          <h3>命中上限</h3>
          <div className="field-grid">
            <div className="field">
              <label>最大命中数</label>
              <input
                type="number"
                min={1}
                value={logic.MaxTargets}
                onChange={(e) =>
                  patchLogic({
                    MaxTargets: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
            <div className="field">
              <label>穿透数</label>
              <input
                type="number"
                min={0}
                value={logic.PierceCount}
                onChange={(e) =>
                  patchLogic({ PierceCount: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </section>

        <section className="module-card">
          <h3>碰撞形状</h3>
          <div className="field-grid">
            <div className="field">
              <label>类型</label>
              <select
                value={logic.CollisionShape?.ShapeType ?? 1}
                onChange={(e) =>
                  patchLogic({
                    CollisionShape: {
                      ShapeType: Number(e.target.value),
                      SizeX: logic.CollisionShape?.SizeX ?? logic.Width * 0.5,
                      SizeY: logic.CollisionShape?.SizeY ?? 0,
                      SizeZ: logic.CollisionShape?.SizeZ ?? 0,
                      OffsetX: logic.CollisionShape?.OffsetX ?? 0,
                      OffsetY: logic.CollisionShape?.OffsetY ?? 0,
                      OffsetZ: logic.CollisionShape?.OffsetZ ?? 0,
                    },
                  })
                }
              >
                <option value={0}>盒</option>
                <option value={1}>球</option>
                <option value={2}>扇</option>
              </select>
            </div>
            <div className="field">
              <label>SizeX</label>
              <input
                type="number"
                step="0.05"
                value={logic.CollisionShape?.SizeX ?? 0}
                onChange={(e) =>
                  patchLogic({
                    CollisionShape: {
                      ShapeType: logic.CollisionShape?.ShapeType ?? 1,
                      SizeX: Number(e.target.value),
                      SizeY: logic.CollisionShape?.SizeY ?? 0,
                      SizeZ: logic.CollisionShape?.SizeZ ?? 0,
                      OffsetX: logic.CollisionShape?.OffsetX ?? 0,
                      OffsetY: logic.CollisionShape?.OffsetY ?? 0,
                      OffsetZ: logic.CollisionShape?.OffsetZ ?? 0,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>SizeY</label>
              <input
                type="number"
                step="0.05"
                value={logic.CollisionShape?.SizeY ?? 0}
                onChange={(e) =>
                  patchLogic({
                    CollisionShape: {
                      ShapeType: logic.CollisionShape?.ShapeType ?? 1,
                      SizeX: logic.CollisionShape?.SizeX ?? 0,
                      SizeY: Number(e.target.value),
                      SizeZ: logic.CollisionShape?.SizeZ ?? 0,
                      OffsetX: logic.CollisionShape?.OffsetX ?? 0,
                      OffsetY: logic.CollisionShape?.OffsetY ?? 0,
                      OffsetZ: logic.CollisionShape?.OffsetZ ?? 0,
                    },
                  })
                }
              />
            </div>
          </div>
          <p className="hint">预览走廊宽优先用 Width；CollisionShape 供运行时碰撞。</p>
        </section>

        <section className="module-card">
          <h3>命中效果</h3>
          <div className="field-grid">
            <div className="field">
              <label>基础伤害</label>
              <input
                type="number"
                value={logic.HitEffect?.Damage?.BaseDamage ?? 0}
                onChange={(e) =>
                  patchLogic({
                    HitEffect: {
                      ...logic.HitEffect,
                      Damage: {
                        BaseDamage: Number(e.target.value),
                        Coefficient:
                          logic.HitEffect?.Damage?.Coefficient ?? 1,
                        DamageType: logic.HitEffect?.Damage?.DamageType ?? 0,
                      },
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>伤害系数</label>
              <input
                type="number"
                step="0.05"
                value={logic.HitEffect?.Damage?.Coefficient ?? 1}
                onChange={(e) =>
                  patchLogic({
                    HitEffect: {
                      ...logic.HitEffect,
                      Damage: {
                        BaseDamage: logic.HitEffect?.Damage?.BaseDamage ?? 0,
                        Coefficient: Number(e.target.value),
                        DamageType: logic.HitEffect?.Damage?.DamageType ?? 0,
                      },
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>伤害类型</label>
              <input
                type="number"
                value={logic.HitEffect?.Damage?.DamageType ?? 0}
                onChange={(e) =>
                  patchLogic({
                    HitEffect: {
                      ...logic.HitEffect,
                      Damage: {
                        BaseDamage: logic.HitEffect?.Damage?.BaseDamage ?? 0,
                        Coefficient:
                          logic.HitEffect?.Damage?.Coefficient ?? 1,
                        DamageType: Number(e.target.value),
                      },
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>受击反馈</label>
              <input
                value={logic.HitFeedback?.AttackType ?? ''}
                onChange={(e) =>
                  patchLogic({
                    HitFeedback: {
                      ...logic.HitFeedback,
                      AttackType: e.target.value,
                      CasterFeedbackType:
                        logic.HitFeedback?.CasterFeedbackType ?? '',
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>施法反馈</label>
              <input
                value={logic.HitFeedback?.CasterFeedbackType ?? ''}
                onChange={(e) =>
                  patchLogic({
                    HitFeedback: {
                      AttackType: logic.HitFeedback?.AttackType ?? '',
                      CasterFeedbackType: e.target.value,
                    },
                  })
                }
              />
            </div>
          </div>
        </section>

        <section className="module-card">
          <h3>表现（Presentation）</h3>
          <div className="field-grid">
            <div className="field full">
              <label>VfxKey</label>
              <input
                value={file.Presentation?.VfxKey ?? ''}
                onChange={(e) => patchPresentation({ VfxKey: e.target.value })}
              />
            </div>
            <div className="field">
              <label>ScaleX</label>
              <input
                type="number"
                step="0.05"
                value={file.Presentation?.VfxScaleX ?? 0.5}
                onChange={(e) =>
                  patchPresentation({ VfxScaleX: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>ScaleY</label>
              <input
                type="number"
                step="0.05"
                value={file.Presentation?.VfxScaleY ?? 0.5}
                onChange={(e) =>
                  patchPresentation({ VfxScaleY: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>YLift</label>
              <input
                type="number"
                step="0.05"
                value={file.Presentation?.VfxYLift ?? 0}
                onChange={(e) =>
                  patchPresentation({ VfxYLift: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </section>

        <section className="module-card">
          <h3>被引用技能</h3>
          {usedBy.length === 0 ? (
            <div className="hint">暂无技能引用此 ProjectileId</div>
          ) : (
            <ul className="debug-list">
              {usedBy.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className="linkish"
                    onClick={() => onOpenSkill?.(s.id)}
                  >
                    {s.id} · {s.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
