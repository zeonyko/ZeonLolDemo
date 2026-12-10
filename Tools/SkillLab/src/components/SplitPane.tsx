import { useCallback, useRef, type ReactNode } from 'react'

interface SplitterProps {
  axis: 'x' | 'y'
  onDrag: (delta: number) => void
  title?: string
}

/** 拖动分割线；delta 为正表示向右/向下增长前一区域 */
export function Splitter({ axis, onDrag, title }: SplitterProps) {
  const last = useRef(0)

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      const el = e.currentTarget
      el.setPointerCapture(e.pointerId)
      last.current = axis === 'x' ? e.clientX : e.clientY
    },
    [axis],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      const cur = axis === 'x' ? e.clientX : e.clientY
      const delta = cur - last.current
      last.current = cur
      if (delta !== 0) onDrag(delta)
    },
    [axis, onDrag],
  )

  return (
    <div
      className={`splitter splitter-${axis}`}
      title={title ?? '拖动调整尺寸'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
      role="separator"
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
    />
  )
}

export function PanelShell({
  className,
  children,
  style,
}: {
  className?: string
  children: ReactNode
  style?: React.CSSProperties
}) {
  return (
    <div className={className} style={style}>
      {children}
    </div>
  )
}
