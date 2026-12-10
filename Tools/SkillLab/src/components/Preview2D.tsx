import { useEffect, useRef } from 'react'
import {
  FACTION_COLOR,
  FACTION_LABEL,
  type SandboxFrame,
  type SandboxModel,
  type SandboxUnit,
} from '../sim/sandbox'

interface Props {
  model: SandboxModel
  frame: SandboxFrame
  units: SandboxUnit[]
  onUnitsChange: (units: SandboxUnit[]) => void
}

const BASE_SCALE = 34
const MIN_SCALE = 12
const MAX_SCALE = 120

export function Preview2D({ model, frame, units, onUnitsChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const unitDragRef = useRef<{ id: string } | null>(null)
  const panDragRef = useRef<{ lastX: number; lastY: number } | null>(null)
  const viewRef = useRef({ panX: 0, panY: 0, scale: BASE_SCALE })
  const drawRef = useRef<() => void>(() => {})
  const zoomLabelRef = useRef<HTMLSpanElement>(null)

  function syncZoomLabel() {
    const el = zoomLabelRef.current
    if (el) el.textContent = `${Math.round((viewRef.current.scale / BASE_SCALE) * 100)}%`
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return

    const originBase = (w: number, h: number) => ({
      x: w * 0.3 + viewRef.current.panX,
      y: h * 0.55 + viewRef.current.panY,
    })

    const toWorld = (sx: number, sy: number, w: number, h: number) => {
      const o = originBase(w, h)
      const scale = viewRef.current.scale
      return {
        x: (sx - o.x) / scale,
        y: (o.y - sy) / scale,
      }
    }

    const toScreen = (x: number, y: number, w: number, h: number) => {
      const o = originBase(w, h)
      const scale = viewRef.current.scale
      return {
        x: o.x + x * scale,
        y: o.y - y * scale,
      }
    }

    const draw = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const dpr = window.devicePixelRatio || 1
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      ctx.clearRect(0, 0, w, h)

      const scale = viewRef.current.scale
      const screenOf = (x: number, y: number) => toScreen(x, y, w, h)

      // 网格（随相机平移）
      drawGrid(ctx, w, h, viewRef.current.panX, viewRef.current.panY, scale)

      if (model.castRange > 0) {
        const caster = frame.units.find((u) => u.id === frame.casterId)
        const c = screenOf(caster?.x ?? 0, caster?.y ?? 0)
        ctx.beginPath()
        ctx.strokeStyle = 'rgba(61, 214, 198, 0.35)'
        ctx.setLineDash([4, 4])
        ctx.arc(c.x, c.y, model.castRange * scale, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }

      for (const active of frame.activeShapes) {
        const caster = frame.units.find((u) => u.id === frame.casterId)
        if (!caster) continue
        drawShape(
          ctx,
          (x, y) => screenOf(x, y),
          caster.x,
          caster.y,
          frame.facing,
          active.hit.Shape,
          scale,
        )
      }

      for (const p of frame.projectiles) {
        const a = screenOf(p.x0, p.y0)
        const b = screenOf(p.x1, p.y1)
        ctx.beginPath()
        ctx.strokeStyle = 'rgba(240, 166, 110, 0.9)'
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }

      for (const unit of frame.units) {
        const s = screenOf(unit.x, unit.y)
        const flashing = frame.flashes.some((f) => f.unitId === unit.id)
        drawUnit(ctx, s.x, s.y, unit, flashing)
        const unitBuffs = frame.buffs.filter((b) => b.unitId === unit.id)
        if (unitBuffs.length) {
          const label = unitBuffs.map((b) => b.name).join(' · ')
          ctx.font = '10px IBM Plex Mono, monospace'
          const tw = ctx.measureText(label).width
          ctx.fillStyle = 'rgba(11,14,19,0.82)'
          ctx.fillRect(s.x - tw / 2 - 4, s.y - 34, tw + 8, 14)
          ctx.strokeStyle = FACTION_COLOR[unit.faction]
          ctx.strokeRect(s.x - tw / 2 - 4, s.y - 34, tw + 8, 14)
          ctx.fillStyle = '#e8eef7'
          ctx.textAlign = 'center'
          ctx.fillText(label, s.x, s.y - 24)
          ctx.textAlign = 'start'
        }
        const flash = frame.flashes.find((f) => f.unitId === unit.id)
        if (flash) {
          ctx.fillStyle = '#ff7a90'
          ctx.font = 'bold 11px IBM Plex Sans, sans-serif'
          ctx.fillText(`-${flash.amount}`, s.x + 12, s.y - 8)
        }
      }

      ctx.fillStyle = 'rgba(11, 14, 19, 0.72)'
      ctx.fillRect(10, 10, 200, 58)
      ctx.strokeStyle = '#2a3444'
      ctx.strokeRect(10, 10, 200, 58)
      ctx.font = '11px IBM Plex Mono, monospace'
      ctx.fillStyle = '#8b98ab'
      ctx.fillText(model.name, 18, 28)
      ctx.fillStyle = '#3dd6c6'
      ctx.fillText(`t = ${frame.time.toFixed(2)}s`, 18, 46)
      ctx.fillStyle = '#e8eef7'
      ctx.fillText(frame.lastKey || '—', 110, 46)
    }

    drawRef.current = draw

    const resize = () => {
      const rect = parent.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      draw()
    }

    const hitTest = (sx: number, sy: number) => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      const world = toWorld(sx, sy, w, h)
      let best: SandboxUnit | null = null
      let bestDist = 0.45
      for (const u of units) {
        const d = Math.hypot(u.x - world.x, u.y - world.y)
        if (d < bestDist) {
          best = u
          bestDist = d
        }
      }
      return best
    }

    const onDown = (e: PointerEvent) => {
      // Unity 场景视图：中键拖动平移视图
      if (e.button === 1) {
        e.preventDefault()
        panDragRef.current = { lastX: e.clientX, lastY: e.clientY }
        unitDragRef.current = null
        canvas.setPointerCapture(e.pointerId)
        canvas.classList.add('panning')
        return
      }

      if (e.button !== 0) return

      const rect = canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const unit = hitTest(sx, sy)
      if (!unit || unit.faction === 'self') return
      if (e.shiftKey) {
        const order: SandboxUnit['faction'][] = ['enemy', 'ally', 'neutral']
        const idx = order.indexOf(unit.faction)
        const next = order[(idx + 1) % order.length]
        onUnitsChange(
          units.map((u) =>
            u.id === unit.id
              ? { ...u, faction: next, label: nextLabel(next, u) }
              : u,
          ),
        )
        return
      }
      unitDragRef.current = { id: unit.id }
      canvas.setPointerCapture(e.pointerId)
    }

    const onMove = (e: PointerEvent) => {
      if (panDragRef.current) {
        const dx = e.clientX - panDragRef.current.lastX
        const dy = e.clientY - panDragRef.current.lastY
        panDragRef.current = { lastX: e.clientX, lastY: e.clientY }
        viewRef.current.panX += dx
        viewRef.current.panY += dy
        draw()
        return
      }
      if (!unitDragRef.current) return
      const rect = canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const world = toWorld(sx, sy, canvas.clientWidth, canvas.clientHeight)
      onUnitsChange(
        units.map((u) =>
          u.id === unitDragRef.current!.id
            ? { ...u, x: world.x, y: world.y }
            : u,
        ),
      )
    }

    const onUp = (e: PointerEvent) => {
      if (panDragRef.current) {
        panDragRef.current = null
        canvas.classList.remove('panning')
        try {
          canvas.releasePointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
      }
      unitDragRef.current = null
    }

    // 阻止中键默认的自动滚动 / 新标签行为（需在 mousedown 阶段拦截）
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault()
    }
    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault()
    }
    const onContextMenu = (e: Event) => {
      if (panDragRef.current) e.preventDefault()
    }
    const onLostCapture = () => {
      panDragRef.current = null
      unitDragRef.current = null
      canvas.classList.remove('panning')
    }

    // Ctrl + 滚轮：以光标为中心缩放视角（类似 Unity Scene）
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      const before = toWorld(sx, sy, w, h)

      const factor = e.deltaY > 0 ? 0.9 : 1.1
      const next = Math.min(
        MAX_SCALE,
        Math.max(MIN_SCALE, viewRef.current.scale * factor),
      )
      if (next === viewRef.current.scale) return
      viewRef.current.scale = next

      // 保持光标下的世界点不变
      const oBaseX = w * 0.3
      const oBaseY = h * 0.55
      viewRef.current.panX = sx - oBaseX - before.x * next
      viewRef.current.panY = sy - oBaseY + before.y * next
      syncZoomLabel()
      draw()
    }

    resize()
    syncZoomLabel()
    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    canvas.addEventListener('mousedown', onMouseDown)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('lostpointercapture', onLostCapture)
    canvas.addEventListener('auxclick', onAuxClick)
    canvas.addEventListener('contextmenu', onContextMenu)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    // 在 wrap 上也拦，避免浏览器页级 Ctrl+滚轮缩放抢走事件
    parent.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      ro.disconnect()
      canvas.removeEventListener('mousedown', onMouseDown)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('lostpointercapture', onLostCapture)
      canvas.removeEventListener('auxclick', onAuxClick)
      canvas.removeEventListener('contextmenu', onContextMenu)
      canvas.removeEventListener('wheel', onWheel)
      parent.removeEventListener('wheel', onWheel)
    }
  }, [model, frame, units, onUnitsChange])

  function resetView() {
    viewRef.current = { panX: 0, panY: 0, scale: BASE_SCALE }
    syncZoomLabel()
    drawRef.current()
  }

  return (
    <div className="subpanel">
      <div className="panel-title">
        <span>运行预览</span>
        <span className="pill">沙盘</span>
        <span className="preview-zoom-readout" ref={zoomLabelRef}>
          100%
        </span>
        <button type="button" className="ghost preview-reset-view" onClick={resetView}>
          复位视角
        </button>
      </div>
      <div className="faction-legend">
        {(['enemy', 'ally', 'neutral', 'self'] as const).map((f) => (
          <span key={f} className="legend-item">
            <i style={{ background: FACTION_COLOR[f] }} />
            {FACTION_LABEL[f]}
          </span>
        ))}
        <span className="legend-tip">
          中键拖动 · Ctrl+滚轮缩放 · 拖拽单位 · Shift+点切换阵营
        </span>
      </div>
      <div className="preview-canvas-wrap">
        <canvas ref={canvasRef} />
      </div>
    </div>
  )
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  panX: number,
  panY: number,
  scale: number,
) {
  const originX = w * 0.3 + panX
  const originY = h * 0.55 + panY
  const step = scale

  ctx.fillStyle = '#0f141c'
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(42, 52, 68, 0.7)'
  ctx.lineWidth = 1
  const startX = originX % step
  const startY = originY % step
  ctx.beginPath()
  for (let x = startX; x < w; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
  }
  for (let y = startY; y < h; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
  }
  ctx.stroke()

  // 世界原点十字
  ctx.strokeStyle = 'rgba(61, 214, 198, 0.25)'
  ctx.beginPath()
  ctx.moveTo(originX, 0)
  ctx.lineTo(originX, h)
  ctx.moveTo(0, originY)
  ctx.lineTo(w, originY)
  ctx.stroke()
}

function nextLabel(faction: SandboxUnit['faction'], unit: SandboxUnit): string {
  if (faction === 'enemy')
    return unit.label.startsWith('A') || unit.label.startsWith('N')
      ? 'E'
      : unit.label
  if (faction === 'ally') return 'A'
  if (faction === 'neutral') return 'N'
  return unit.label
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: SandboxUnit,
  flashing: boolean,
) {
  const color = FACTION_COLOR[unit.faction]
  ctx.beginPath()
  ctx.fillStyle = flashing ? '#fff' : color
  ctx.arc(x, y, unit.faction === 'self' ? 11 : 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#0b0e13'
  ctx.font = 'bold 10px IBM Plex Sans, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(unit.label, x, y + 0.5)
  ctx.textAlign = 'start'
  ctx.textBaseline = 'alphabetic'

  const ratio = unit.maxHp > 0 ? unit.hp / unit.maxHp : 0
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(x - 14, y + 12, 28, 4)
  ctx.fillStyle = color
  ctx.fillRect(x - 14, y + 12, 28 * ratio, 4)
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  toScreen: (x: number, y: number) => { x: number; y: number },
  casterX: number,
  casterY: number,
  facing: number,
  shape: {
    ShapeType: number
    SizeX: number
    SizeY: number
    SizeZ: number
    OffsetX: number
    OffsetY: number
    OffsetZ: number
  },
  scale: number,
) {
  const ox = shape.OffsetZ || 0
  const oy = shape.OffsetX || 0
  const cx = casterX + Math.cos(facing) * ox - Math.sin(facing) * oy
  const cy = casterY + Math.sin(facing) * ox + Math.cos(facing) * oy
  const center = toScreen(cx, cy)

  ctx.save()
  ctx.translate(center.x, center.y)
  ctx.rotate(-facing)
  ctx.fillStyle = 'rgba(240, 166, 110, 0.28)'
  ctx.strokeStyle = 'rgba(240, 166, 110, 0.9)'
  ctx.lineWidth = 1.5

  const type = shape.ShapeType
  if (type === 1) {
    const r = Math.max(shape.SizeX, 0.2) * scale
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else if (type === 2) {
    const r = Math.max(shape.SizeX, 0.2) * scale
    const half = ((shape.SizeY || 60) * Math.PI) / 180 / 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r, -half, half)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else {
    const hw = Math.max(shape.SizeX, 0.2) * scale * 0.5
    const hh = Math.max(shape.SizeY || shape.SizeX, 0.2) * scale * 0.5
    ctx.beginPath()
    ctx.rect(-hw, -hh, hw * 2, hh * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}
