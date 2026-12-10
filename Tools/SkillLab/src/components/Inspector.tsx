import { useEffect, useMemo, useState } from 'react'
import { buffName } from '../data/buffs'
import type { ProjectileFile } from '../data/projectiles'
import {
  activeSemanticNode,
  buildSemanticChain,
  summarizeSkill,
  type SemanticNode,
} from '../lib/chain'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import { TRACK_META } from '../types/skill'
import { CastRulesEditor } from './CastRulesEditor'
import { JudgmentEditor } from './JudgmentEditor'
import { ProjectileModule } from './ProjectileModule'
import { SkillChain } from './SkillChain'
import { TargetEditor } from './TargetEditor'

export type ModuleTab = 'target' | 'cast' | 'judgment' | 'projectile' | 'more'

interface Props {
  file: SkillConfigFile
  selected: ClipRef | null
  selectedNodeId: string | null
  time: number
  moduleTab: ModuleTab
  onModuleTab: (tab: ModuleTab) => void
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  onSelectNode: (node: SemanticNode) => void
  onClearSelection: () => void
  projectileDrafts: Record<number, ProjectileFile>
  onProjectileDraft: (id: number, file: ProjectileFile) => void
}

export function moduleTabFromNode(node: SemanticNode): ModuleTab {
  switch (node.kind) {
    case 'target':
      return 'target'
    case 'cast':
    case 'window':
    case 'end':
      return 'cast'
    case 'collision':
    case 'effect':
    case 'area':
    case 'motion':
      return 'judgment'
    case 'projectile':
      return 'projectile'
    default:
      return 'more'
  }
}

export function Inspector({
  file,
  selected,
  selectedNodeId,
  time,
  moduleTab,
  onModuleTab,
  onPatchLogic,
  onPatchClip,
  onSelectNode,
  onClearSelection,
  projectileDrafts,
  onProjectileDraft,
}: Props) {
  const [moreSub, setMoreSub] = useState<'chain' | 'clip'>('chain')
  const logic = file.Logic
  const nodes = useMemo(() => buildSemanticChain(file), [file])
  const summary = useMemo(() => summarizeSkill(file), [file])
  const active = useMemo(() => activeSemanticNode(nodes, time), [nodes, time])

  useEffect(() => {
    if (!selectedNodeId) return
    const node = nodes.find((n) => n.id === selectedNodeId)
    if (node) onModuleTab(moduleTabFromNode(node))
  }, [selectedNodeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const clip =
    selected == null
      ? null
      : selected.side === 'logic'
        ? logic.Clips[selected.index]
        : file.Presentation?.Clips?.[selected.index]

  return (
    <aside className="panel inspector">
      <div className="panel-title">
        <span>通用模块</span>
        <span className="pill">{logic.SkillId}</span>
      </div>

      <div className="inspector-hero">
        <div className="inspector-hero-title">{logic.Name}</div>
        <div className="inspector-badges">
          <span className="badge">{summary.typeLabel}</span>
          <span className="badge">{summary.targetLabel}</span>
          <span className="badge accent">{summary.resolveMode}</span>
        </div>
        <div className="kv compact">
          <span>射程 / CD / 蓝 / 伤</span>
          <b>
            {logic.CastRange} / {logic.Cooldown}s / {logic.CostMana} /{' '}
            {logic.Damage}
          </b>
        </div>
      </div>

      <div className="tab-bar tabs-5">
        {(
          [
            ['target', '目标'],
            ['cast', '施放'],
            ['judgment', '判定'],
            ['projectile', '投射物'],
            ['more', '更多'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={moduleTab === id ? 'active' : ''}
            onClick={() => onModuleTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="panel-body">
        {moduleTab === 'target' && (
          <TargetEditor
            file={file}
            onPatchLogic={onPatchLogic}
            onPatchClip={onPatchClip}
          />
        )}
        {moduleTab === 'cast' && (
          <CastRulesEditor file={file} onPatchLogic={onPatchLogic} />
        )}
        {moduleTab === 'judgment' && (
          <JudgmentEditor file={file} onPatchLogic={onPatchLogic} />
        )}
        {moduleTab === 'projectile' && (
          <ProjectileModule
            file={file}
            onPatchLogic={onPatchLogic}
            projectileDrafts={projectileDrafts}
            onProjectileDraft={onProjectileDraft}
          />
        )}
        {moduleTab === 'more' && (
          <section className="inspector-section">
            <div className="preset-row">
              <button
                type="button"
                className={moreSub === 'chain' ? 'primary' : ''}
                onClick={() => setMoreSub('chain')}
              >
                链路
              </button>
              <button
                type="button"
                className={moreSub === 'clip' ? 'primary' : ''}
                onClick={() => setMoreSub('clip')}
              >
                Clip
              </button>
            </div>

            {moreSub === 'chain' && (
              <>
                <p className="hint">点击节点会跳到对应通用模块。</p>
                <SkillChain
                  nodes={nodes}
                  time={time}
                  activeId={active?.id ?? null}
                  selectedId={selectedNodeId}
                  onSelect={(node) => {
                    onSelectNode(node)
                    onModuleTab(moduleTabFromNode(node))
                  }}
                  layout="vertical"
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
              </>
            )}

            {moreSub === 'clip' && (
              <>
                <div className="row-between">
                  <h3>选中 Clip</h3>
                  {selected && (
                    <button
                      type="button"
                      className="ghost"
                      onClick={onClearSelection}
                    >
                      清除
                    </button>
                  )}
                </div>
                {!clip || !selected ? (
                  <div className="empty" style={{ padding: 0 }}>
                    在时间轴点选 Clip。目标 / 施放 / 判定 / 投射物请用上方模块页。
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
                      <label>Key</label>
                      <input
                        value={clip.Key}
                        onChange={(e) =>
                          onPatchClip(selected, { Key: e.target.value })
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
                          onPatchClip(selected, {
                            Time: Number(e.target.value),
                          })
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
                )}
              </>
            )}
          </section>
        )}
      </div>
    </aside>
  )
}
