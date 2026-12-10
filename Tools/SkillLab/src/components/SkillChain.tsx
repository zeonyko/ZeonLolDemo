import type { ChainStep } from '../lib/chain'

interface Props {
  steps: ChainStep[]
  time: number
  activeId: string | null
  selectedId: string | null
  onSelect: (step: ChainStep) => void
}

const KIND_CLASS: Record<ChainStep['kind'], string> = {
  phase: 'chain-step phase',
  hit: 'chain-step hit',
  motion: 'chain-step motion',
  window: 'chain-step window',
  other: 'chain-step',
}

export function SkillChain({
  steps,
  time,
  activeId,
  selectedId,
  onSelect,
}: Props) {
  if (steps.length === 0) {
    return <div className="empty">这条技能还没有 Logic Clip</div>
  }

  return (
    <div className="skill-chain" role="list">
      {steps.map((step, i) => {
        const reached = step.time <= time + 1e-4
        const isActive = activeId === step.id
        const isSelected = selectedId === step.id
        return (
          <button
            key={step.id}
            type="button"
            role="listitem"
            className={`${KIND_CLASS[step.kind]}${reached ? ' reached' : ''}${
              isActive ? ' active' : ''
            }${isSelected ? ' selected' : ''}`}
            onClick={() => onSelect(step)}
            title={step.summary}
          >
            <span className="chain-time">{step.time.toFixed(2)}s</span>
            <span className="chain-key">{step.label}</span>
            <span className="chain-sum">{step.summary}</span>
            {i < steps.length - 1 && <span className="chain-arrow" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}
