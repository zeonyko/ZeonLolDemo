import type { SemanticKind, SemanticNode } from '../lib/chain'

interface Props {
  nodes: SemanticNode[]
  time: number
  activeId: string | null
  selectedId: string | null
  onSelect: (node: SemanticNode) => void
  layout?: 'horizontal' | 'vertical'
}

const KIND_LABEL: Record<SemanticKind, string> = {
  target: '目标',
  cast: '施法',
  motion: '位移',
  collision: '碰撞',
  projectile: '子弹',
  area: '区域',
  effect: '效果',
  window: '窗口',
  end: '收招',
}

export function SkillChain({
  nodes,
  time,
  activeId,
  selectedId,
  onSelect,
  layout = 'vertical',
}: Props) {
  if (nodes.length === 0) {
    return <div className="empty">无法从配置生成技能链路</div>
  }

  return (
    <div
      className={`skill-chain ${layout === 'horizontal' ? 'horizontal' : 'vertical'}`}
      role="list"
    >
      {nodes.map((node, i) => {
        const reached =
          node.time == null ? true : node.time <= time + 1e-4
        const isActive = activeId === node.id
        const isSelected = selectedId === node.id
        return (
          <div key={node.id} className="chain-item" role="listitem">
            <button
              type="button"
              className={`chain-step kind-${node.kind}${reached ? ' reached' : ''}${
                isActive ? ' active' : ''
              }${isSelected ? ' selected' : ''}`}
              onClick={() => onSelect(node)}
              title={node.details.join('\n')}
            >
              <span className="chain-kind">{KIND_LABEL[node.kind]}</span>
              <span className="chain-key">{node.title}</span>
              <span className="chain-sum">{node.subtitle}</span>
              {node.time != null && (
                <span className="chain-time">{node.time.toFixed(2)}s</span>
              )}
            </button>
            {i < nodes.length - 1 && (
              <span className="chain-connector" aria-hidden>
                {layout === 'horizontal' ? '→' : '↓'}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
