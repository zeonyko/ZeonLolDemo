import {
  PIPELINE_CATALOG,
  buildPipelineModules,
  pipelineCardSummary,
  type PipelineModuleKind,
} from '../lib/pipeline'
import type { SkillConfigFile } from '../types/skill'

interface Props {
  file: SkillConfigFile
  selected: PipelineModuleKind
  onSelect: (kind: PipelineModuleKind) => void
  onAdd: (kind: PipelineModuleKind) => void
  onRemove: (kind: PipelineModuleKind) => void
}

export function PipelineCanvas({
  file,
  selected,
  onSelect,
  onAdd,
  onRemove,
}: Props) {
  const active = buildPipelineModules(file)
  const missing = PIPELINE_CATALOG.filter((d) => !active.includes(d.kind))

  return (
    <div className="pipeline-canvas">
      <div className="pipeline-canvas-head">
        <div>
          <div className="pipeline-title">技能流水线</div>
          <div className="pipeline-sub">
            通用模块即链路节点 · 默认「目标 → 施放 → 判定」· 可自由加减组合
          </div>
        </div>
        <div className="pipeline-add">
          <span className="preset-label">添加模块</span>
          {missing.length === 0 ? (
            <span className="hint" style={{ margin: 0 }}>
              已全部挂上
            </span>
          ) : (
            missing.map((m) => (
              <button key={m.kind} type="button" onClick={() => onAdd(m.kind)}>
                + {m.title}
              </button>
            ))
          )}
        </div>
      </div>

      <div className="pipeline-flow" role="list">
        {active.map((kind, index) => {
          const def = PIPELINE_CATALOG.find((d) => d.kind === kind)!
          const summary = pipelineCardSummary(file, kind)
          const isSelected = selected === kind
          return (
            <div className="pipeline-flow-item" key={kind} role="listitem">
              <button
                type="button"
                className={`pipeline-card kind-${kind}${isSelected ? ' selected' : ''}`}
                onClick={() => onSelect(kind)}
              >
                <div className="pipeline-card-top">
                  <span className="pipeline-idx">{index + 1}</span>
                  <span className="pipeline-card-title">{def.title}</span>
                  {!def.required && (
                    <span
                      className="pipeline-remove"
                      title="从流水线移除"
                      onClick={(e) => {
                        e.stopPropagation()
                        onRemove(kind)
                      }}
                    >
                      ×
                    </span>
                  )}
                </div>
                <div className="pipeline-card-sub">{summary.subtitle}</div>
                {summary.details[0] && (
                  <div className="pipeline-card-detail">{summary.details[0]}</div>
                )}
              </button>
              {index < active.length - 1 && (
                <span className="pipeline-arrow" aria-hidden>
                  →
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
