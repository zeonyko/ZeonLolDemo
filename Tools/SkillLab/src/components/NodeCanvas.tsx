import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  ADDABLE_FLOW,
  addFlowNode,
  buildFlowGraph,
  removeFlowNode,
  type AddableFlowKind,
  type FlowNode,
} from '../lib/pipeline'
import {
  kindAccent,
  kindTitle,
  nodeSummaryLines,
} from '../lib/nodeSummary'
import type { NodePositions } from '../lib/editorLayout'
import type { SkillConfigFile } from '../types/skill'

const NODE_W = 196
const NODE_H = 118

interface Props {
  file: SkillConfigFile
  skillId: number
  selectedId: string | null
  positions: NodePositions
  onPositionsChange: (next: NodePositions) => void
  onSelect: (node: FlowNode | null) => void
  onChange: (file: SkillConfigFile) => void
  playingTime: number
  playing?: boolean
}

export function NodeCanvas({
  file,
  selectedId,
  positions,
  onPositionsChange,
  onSelect,
  onChange,
  playingTime,
  playing = false,
}: Props) {
  const { nodes, edges } = useMemo(() => buildFlowGraph(file), [file])
  const viewportRef = useRef<HTMLDivElement>(null)
  const [pan, setPan] = useState({ x: 40, y: 40 })
  const [zoom, setZoom] = useState(1)
  const [spaceDown, setSpaceDown] = useState(false)
  const [panning, setPanning] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const dragNode = useRef<{ id: string; ox: number; oy: number } | null>(null)
  const panDrag = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null,
  )

  const layoutPositions = useMemo(() => {
    const next: NodePositions = { ...positions }
    const logic = nodes.filter((n) => n.kind !== 'presentation')
    const presentation = nodes.filter((n) => n.kind === 'presentation')
    logic.forEach((n, i) => {
      if (!next[n.id]) {
        next[n.id] = { x: 40 + i * (NODE_W + 72), y: 48 }
      }
    })
    presentation.forEach((n, i) => {
      if (!next[n.id]) {
        next[n.id] = { x: 40 + (i + 1) * (NODE_W + 72), y: 220 }
      }
    })
    return next
  }, [nodes, positions])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        if (e.type === 'keydown') {
          e.preventDefault()
          setSpaceDown(true)
        } else setSpaceDown(false)
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (isTypingTarget(e.target) || !selectedId) return
        const node = nodes.find((n) => n.id === selectedId)
        if (!node || node.kind === 'target' || node.kind === 'cast') return
        e.preventDefault()
        onChange(removeFlowNode(file, node))
        onSelect(null)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        // copy: re-add same kind for judgment/projectile/etc.
        if (isTypingTarget(e.target) || !selectedId) return
        const node = nodes.find((n) => n.id === selectedId)
        if (!node || node.kind === 'target' || node.kind === 'cast') return
        if (
          node.kind === 'judgment' ||
          node.kind === 'projectile' ||
          node.kind === 'motion' ||
          node.kind === 'area' ||
          node.kind === 'window' ||
          node.kind === 'presentation'
        ) {
          e.preventDefault()
          onChange(addFlowNode(file, node.kind))
        }
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [file, nodes, onChange, onSelect, selectedId])

  function autoLayout() {
    const next: NodePositions = {}
    const logic = nodes.filter((n) => n.kind !== 'presentation')
    const presentation = nodes.filter((n) => n.kind === 'presentation')
    logic.forEach((n, i) => {
      next[n.id] = { x: 48 + i * (NODE_W + 80), y: 56 }
    })
    presentation.forEach((n, i) => {
      next[n.id] = { x: 48 + (i + 1) * (NODE_W + 80), y: 230 }
    })
    onPositionsChange(next)
    setPan({ x: 24, y: 24 })
    setZoom(1)
  }

  function add(kind: AddableFlowKind) {
    onChange(addFlowNode(file, kind))
    setMenu(null)
  }

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const factor = e.deltaY > 0 ? 0.92 : 1.08
    setZoom((z) => Math.min(1.8, Math.max(0.45, Number((z * factor).toFixed(3)))))
  }, [])

  function startPan(e: ReactPointerEvent) {
    if (!(spaceDown || e.button === 1 || (e.button === 0 && e.altKey))) return false
    panDrag.current = {
      x: e.clientX,
      y: e.clientY,
      px: pan.x,
      py: pan.y,
    }
    setPanning(true)
    e.currentTarget.setPointerCapture(e.pointerId)
    return true
  }

  function onViewportPointerDown(e: ReactPointerEvent) {
    if (startPan(e)) return
    if (e.button === 0 && e.target === e.currentTarget) {
      onSelect(null)
      setMenu(null)
    }
  }

  function onViewportPointerMove(e: ReactPointerEvent) {
    if (panDrag.current) {
      const d = panDrag.current
      setPan({
        x: d.px + (e.clientX - d.x),
        y: d.py + (e.clientY - d.y),
      })
      return
    }
    if (dragNode.current) {
      const d = dragNode.current
      const pos = layoutPositions[d.id] ?? { x: 0, y: 0 }
      const nx = pos.x + (e.clientX - d.ox) / zoom
      const ny = pos.y + (e.clientY - d.oy) / zoom
      d.ox = e.clientX
      d.oy = e.clientY
      onPositionsChange({ ...layoutPositions, [d.id]: { x: nx, y: ny } })
    }
  }

  function endPointer(e: ReactPointerEvent) {
    panDrag.current = null
    dragNode.current = null
    setPanning(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  function startNodeDrag(e: ReactPointerEvent, id: string) {
    if (spaceDown) return
    e.stopPropagation()
    dragNode.current = { id, ox: e.clientX, oy: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const worldW = Math.max(
    800,
    ...nodes.map((n) => (layoutPositions[n.id]?.x ?? 0) + NODE_W + 120),
  )
  const worldH = Math.max(
    400,
    ...nodes.map((n) => (layoutPositions[n.id]?.y ?? 0) + NODE_H + 120),
  )

  return (
    <div className="node-canvas">
      <div className="node-canvas-toolbar">
        <span className="panel-kicker">技能逻辑画布</span>
        <div className="node-canvas-actions">
          <button type="button" onClick={autoLayout}>
            自动整理
          </button>
          <button type="button" onClick={() => setZoom(1)}>
            100%
          </button>
          <span className="hint-inline">
            空格+拖动画布 · 滚轮缩放 · Delete 删除 · Ctrl+D 复制同类
          </span>
        </div>
        <div className="pipeline-add">
          {ADDABLE_FLOW.map((m) => (
            <button key={m.kind} type="button" onClick={() => add(m.kind)}>
              + {m.title}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`node-viewport${spaceDown || panning ? ' panning' : ''}`}
        ref={viewportRef}
        onWheel={onWheel}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onViewportPointerMove}
        onPointerUp={endPointer}
        onDoubleClick={(e) => {
          if (e.target !== e.currentTarget) return
          const rect = e.currentTarget.getBoundingClientRect()
          setMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top })
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          const rect = e.currentTarget.getBoundingClientRect()
          setMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top })
        }}
      >
        <div
          className="node-world"
          style={{
            width: worldW,
            height: worldH,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          <svg className="node-edges" width={worldW} height={worldH}>
            <defs>
              <marker
                id="node-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#66758a" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const a = layoutPositions[edge.from]
              const b = layoutPositions[edge.to]
              if (!a || !b) return null
              const x1 = a.x + NODE_W
              const y1 = a.y + NODE_H / 2
              const x2 = b.x
              const y2 = b.y + NODE_H / 2
              const dx = Math.max(40, (x2 - x1) * 0.45)
              const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke="#66758a"
                  strokeWidth={2}
                  markerEnd="url(#node-arrow)"
                />
              )
            })}
          </svg>

          {nodes.map((node) => {
            const pos = layoutPositions[node.id] ?? { x: 0, y: 0 }
            const lines = nodeSummaryLines(file, node)
            const accent = kindAccent(node.kind)
            const active =
              playing &&
              node.time != null &&
              Math.abs(playingTime - node.time) < 0.08
            return (
              <div
                key={node.id}
                className={`bp-node kind-${node.kind}${selectedId === node.id ? ' selected' : ''}${active ? ' executing' : ''}`}
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: NODE_W,
                  ['--node-accent' as string]: accent,
                }}
                onPointerDown={(e) => {
                  const n = nodes.find((x) => x.id === node.id)
                  if (n) onSelect(n)
                  startNodeDrag(e, node.id)
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  onSelect(node)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onSelect(node)
                }}
              >
                <div className="bp-port bp-port-in" />
                <div className="bp-port bp-port-out" />
                <div className="bp-node-titlebar">
                  <span>{kindTitle(node.kind)}</span>
                  {node.kind !== 'target' && node.kind !== 'cast' && (
                    <button
                      type="button"
                      className="bp-node-more"
                      title="删除"
                      onClick={(e) => {
                        e.stopPropagation()
                        onChange(removeFlowNode(file, node))
                        if (selectedId === node.id) onSelect(null)
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
                <div className="bp-node-name">{node.title}</div>
                <div className="bp-node-rows">
                  {lines.map((row) => (
                    <div className="bp-node-row" key={row.label}>
                      <span>{row.label}</span>
                      <strong>{row.value}</strong>
                    </div>
                  ))}
                </div>
                <div className="bp-node-foot">点击查看完整参数</div>
              </div>
            )
          })}
        </div>

        {menu && (
          <div
            className="canvas-context-menu"
            style={{ left: menu.x, top: menu.y }}
          >
            <div className="canvas-context-title">添加节点</div>
            {ADDABLE_FLOW.map((m) => (
              <button key={m.kind} type="button" onClick={() => add(m.kind)}>
                {m.title}
              </button>
            ))}
            <button type="button" onClick={autoLayout}>
              自动整理
            </button>
            <button type="button" onClick={() => setMenu(null)}>
              取消
            </button>
          </div>
        )}

        <Minimap
          nodes={nodes}
          positions={layoutPositions}
          pan={pan}
          zoom={zoom}
          worldW={worldW}
          worldH={worldH}
          selectedId={selectedId}
          onJump={(x, y) => setPan({ x, y })}
        />
      </div>
    </div>
  )
}

function Minimap({
  nodes,
  positions,
  pan,
  zoom,
  worldW,
  worldH,
  selectedId,
  onJump,
}: {
  nodes: FlowNode[]
  positions: NodePositions
  pan: { x: number; y: number }
  zoom: number
  worldW: number
  worldH: number
  selectedId: string | null
  onJump: (x: number, y: number) => void
}) {
  const mw = 140
  const mh = 88
  const sx = mw / worldW
  const sy = mh / worldH
  const s = Math.min(sx, sy)

  return (
    <button
      type="button"
      className="node-minimap"
      title="缩略图 · 点击跳转"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const mx = (e.clientX - rect.left) / s
        const my = (e.clientY - rect.top) / s
        onJump(-(mx * zoom - 80), -(my * zoom - 60))
      }}
    >
      <svg width={mw} height={mh}>
        {nodes.map((n) => {
          const p = positions[n.id]
          if (!p) return null
          return (
            <rect
              key={n.id}
              x={p.x * s}
              y={p.y * s}
              width={NODE_W * s}
              height={NODE_H * s}
              fill={selectedId === n.id ? kindAccent(n.kind) : '#2a3444'}
              stroke={kindAccent(n.kind)}
              strokeWidth={1}
            />
          )
        })}
        <rect
          x={(-pan.x / zoom) * s}
          y={(-pan.y / zoom) * s}
          width={(800 / zoom) * s}
          height={(400 / zoom) * s}
          fill="none"
          stroke="#3dd6c6"
          strokeWidth={1}
          opacity={0.8}
        />
      </svg>
    </button>
  )
}

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable
  )
}
