import { useMemo, useState } from 'react'
import { buffName } from '../data/buffs'
import {
  activeChainStep,
  buildLogicChain,
  summarizeSkill,
  type ChainStep,
} from '../lib/chain'
import type { SkillClip, SkillConfigFile } from '../types/skill'
import {
  SKILL_TYPE_LABELS,
  TARGET_TYPE_LABELS,
  TRACK_META,
} from '../types/skill'
import type { ClipRef } from './TimelineEditor'
import { SkillChain } from './SkillChain'

type Tab = 'overview' | 'header' | 'clip'

interface Props {
  file: SkillConfigFile
  selected: ClipRef | null
  time: number
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  onSelectStep: (step: ChainStep) => void
  onClearSelection: () => void
}

export function Inspector({
  file,
  selected,
  time,
  onPatchLogic,
  onPatchClip,
  onSelectStep,
  onClearSelection,
}: Props) {
  const [tab, setTab] = useState<Tab>('overview')
  const logic = file.Logic
  const steps = useMemo(() => buildLogicChain(file), [file])
  const summary = useMemo(() => summarizeSkill(file), [file])
  const active = useMemo(() => activeChainStep(steps, time), [steps, time])

  const clip =
    selected == null
      ? null
      : selected.side === 'logic'
        ? logic.Clips[selected.index]
        : file.Presentation?.Clips?.[selected.index]

  const selectedStepId =
    selected?.side === 'logic'
      ? steps.find((s) => s.ref.index === selected.index)?.id ?? null
      : null

  function goTab(next: Tab) {
    setTab(next)
  }

  return (
    <aside className="panel inspector">
      <div className="panel-title">
        <span>技能看板</span>
        <span className="pill">{logic.SkillId}</span>
      </div>

      <div className="inspector-hero">
        <div className="inspector-hero-title">{logic.Name}</div>
        <div className="inspector-badges">
          <span className="badge">{summary.typeLabel}</span>
          <span className="badge">{summary.targetLabel}</span>
          <span className="badge accent">{summary.resolveMode}</span>
          {summary.hasMotion && <span className="badge">含位移</span>}
          {summary.hitCount > 0 && (
            <span className="badge">命中段 {summary.hitCount}</span>
          )}
          {summary.projectileCount > 0 && (
            <span className="badge">弹道 {summary.projectileCount}</span>
          )}
        </div>
        <div className="kv compact">
          <span>射程 / CD / 蓝 / 伤</span>
          <b>
            {logic.CastRange} / {logic.Cooldown}s / {logic.CostMana} /{' '}
            {logic.Damage}
          </b>
        </div>
      </div>

      <div className="tab-bar">
        <button
          type="button"
          className={tab === 'overview' ? 'active' : ''}
          onClick={() => goTab('overview')}
        >
          链路总览
        </button>
        <button
          type="button"
          className={tab === 'header' ? 'active' : ''}
          onClick={() => goTab('header')}
        >
          技能头
        </button>
        <button
          type="button"
          className={tab === 'clip' ? 'active' : ''}
          onClick={() => goTab('clip')}
        >
          Clip 详情
        </button>
      </div>

      <div className="panel-body">
        {tab === 'overview' && (
          <section className="inspector-section">
            <h3>施法链路</h3>
            <p className="hint">
              点击步骤可跳到时间轴对应 Clip；播放时当前步骤会高亮。
            </p>
            <SkillChain
              steps={steps}
              time={time}
              activeId={active?.id ?? null}
              selectedId={selectedStepId}
              onSelect={(step) => {
                onSelectStep(step)
                setTab('clip')
              }}
            />
            {summary.buffIds.length > 0 && (
              <>
                <h3 style={{ marginTop: 16 }}>涉及 Buff</h3>
                <div className="chip-row">
                  {summary.buffIds.map((id) => (
                    <span className="chip" key={id}>
                      {buffName(id)} · {id}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {tab === 'header' && (
          <section className="inspector-section">
            <h3>身份</h3>
            <div className="field-grid">
              <div className="field">
                <label>SkillId</label>
                <input value={logic.SkillId} readOnly />
              </div>
              <div className="field">
                <label>普攻</label>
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
              <div className="field full">
                <label>名称</label>
                <input
                  value={logic.Name}
                  onChange={(e) => onPatchLogic({ Name: e.target.value })}
                />
              </div>
            </div>

            <h3>施法</h3>
            <div className="field-grid">
              <div className="field">
                <label>类型</label>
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

            <h3>规则</h3>
            <div className="field-grid">
              <div className="field">
                <label>眩晕可放</label>
                <select
                  value={logic.CanCastInStun ? 1 : 0}
                  onChange={(e) =>
                    onPatchLogic({
                      CanCastInStun: Number(e.target.value) === 1,
                    })
                  }
                >
                  <option value={0}>否</option>
                  <option value={1}>是</option>
                </select>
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
                  <option value={0}>否</option>
                  <option value={1}>是</option>
                </select>
              </div>
            </div>

            <h3>由时间轴推导</h3>
            <div className="kv">
              <span>Resolve</span>
              <b>{summary.resolveMode}</b>
            </div>
            <div className="kv">
              <span>Logic Clips</span>
              <b>{logic.Clips.length}</b>
            </div>
            <div className="kv">
              <span>Presentation Clips</span>
              <b>{file.Presentation?.Clips?.length ?? 0}</b>
            </div>
          </section>
        )}

        {tab === 'clip' && (
          <section className="inspector-section">
            <div className="row-between">
              <h3>选中 Clip</h3>
              {selected && (
                <button type="button" className="ghost" onClick={onClearSelection}>
                  清除选中
                </button>
              )}
            </div>
            {!clip || !selected ? (
              <div className="empty" style={{ padding: 0 }}>
                点链路步骤或时间轴 Clip 查看详情。技能头与整条链路仍在「链路总览 / 技能头」。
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
                    onChange={(e) =>
                      onPatchClip(selected, { Key: e.target.value })
                    }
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
                      onPatchClip(selected, {
                        Duration: Number(e.target.value),
                      })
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
                    <label>Hit 载荷</label>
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
                    {(clip.Hit.ShapeHits ?? []).map((shape, i) => (
                      <div className="hit-card" key={i}>
                        <div className="kv">
                          <span>{shape.Name || `形状 ${i + 1}`}</span>
                          <b>
                            Rel {shape.Anchor?.Relation ?? 2} · Max{' '}
                            {shape.Anchor?.MaxTargetCount ?? 1}
                          </b>
                        </div>
                        {(shape.Effect?.TargetBuffs ?? []).map((b) => (
                          <div className="kv" key={`${b.BuffId}-${b.OverrideDuration}`}>
                            <span>→ {buffName(b.BuffId)}</span>
                            <b>{b.OverrideDuration || '默认'}s</b>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  )
}
