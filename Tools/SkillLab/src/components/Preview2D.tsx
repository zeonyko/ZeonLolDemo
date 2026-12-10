import { useEffect, useRef } from 'react'
import type { PlaybackModel, SimFrame } from '../sim/playback'
import { SHAPE_TYPE_LABELS } from '../types/skill'

interface Props {
  model: PlaybackModel
  frame: SimFrame
}

const SCALE = 36

export function Preview2D({ model, frame }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return

    const resize = () => {
      const rect = parent.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      draw()
    }

    const draw = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const dpr = window.devicePixelRatio || 1
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      ctx.clearRect(0, 0, w, h)

      const originX = w * 0.28
      const originY = h * 0.55

      const toScreen = (x: number, y: number) => ({
        x: originX + x * SCALE,
        y: originY - y * SCALE,
      })

      // cast range
      if (model.castRange > 0) {
        ctx.beginPath()
        ctx.strokeStyle = 'rgba(61, 214, 198, 0.35)'
        ctx.lineWidth = 1.5
        ctx.setLineDash([4, 4])
        ctx.arc(originX, originY, model.castRange * SCALE, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }

      // target
      const target = toScreen(frame.targetX, frame.targetY)
      drawUnit(ctx, target.x, target.y, '#ff7a90', '01')

      // active shapes relative to caster facing toward target
      for (const active of frame.activeShapes) {
        drawShape(ctx, toScreen, frame.casterX, frame.casterY, frame.facing, active.hit.Shape)
      }

      // caster
      const caster = toScreen(frame.casterX, frame.casterY)
      drawUnit(ctx, caster.x, caster.y, '#3dd6c6', 'P')

      // facing marker
      ctx.beginPath()
      ctx.strokeStyle = 'rgba(232, 238, 247, 0.55)'
      ctx.moveTo(caster.x, caster.y)
      ctx.lineTo(
        caster.x + Math.cos(frame.facing) * 18,
        caster.y - Math.sin(frame.facing) * 18,
      )
      ctx.stroke()

      // hud
      ctx.fillStyle = 'rgba(11, 14, 19, 0.72)'
      ctx.fillRect(10, 10, 168, 54)
      ctx.strokeStyle = '#2a3444'
      ctx.strokeRect(10, 10, 168, 54)
      ctx.fillStyle = '#8b98ab'
      ctx.font = '11px IBM Plex Mono, monospace'
      ctx.fillText(model.name, 18, 28)
      ctx.fillStyle = '#3dd6c6'
      ctx.fillText(`t = ${frame.time.toFixed(2)}s`, 18, 46)
      if (frame.lastKey) {
        ctx.fillStyle = '#e8eef7'
        ctx.fillText(frame.lastKey, 100, 46)
      }
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [model, frame])

  return (
    <div className="subpanel">
      <div className="panel-title">
        <span>运行预览</span>
        <span className="pill">2D</span>
      </div>
      <div className="preview-canvas-wrap">
        <canvas ref={canvasRef} />
      </div>
    </div>
  )
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  label: string,
) {
  ctx.beginPath()
  ctx.fillStyle = color
  ctx.arc(x, y, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#0b0e13'
  ctx.font = 'bold 10px IBM Plex Sans, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x, y + 0.5)
  ctx.textAlign = 'start'
  ctx.textBaseline = 'alphabetic'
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
) {
  const forward = facing
  const ox = shape.OffsetZ || 0
  const oy = shape.OffsetX || 0
  const cx = casterX + Math.cos(forward) * ox - Math.sin(forward) * oy
  const cy = casterY + Math.sin(forward) * ox + Math.cos(forward) * oy
  const center = toScreen(cx, cy)

  ctx.save()
  ctx.translate(center.x, center.y)
  ctx.rotate(-forward)
  ctx.fillStyle = 'rgba(240, 166, 110, 0.28)'
  ctx.strokeStyle = 'rgba(240, 166, 110, 0.9)'
  ctx.lineWidth = 1.5

  const type = shape.ShapeType
  if (type === 1) {
    const r = Math.max(shape.SizeX, 0.2) * SCALE
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else if (type === 2) {
    const r = Math.max(shape.SizeX, 0.2) * SCALE
    const half = ((shape.SizeY || 60) * Math.PI) / 180 / 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r, -half, half)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else {
    const hw = Math.max(shape.SizeX, 0.2) * SCALE * 0.5
    const hh = Math.max(shape.SizeY || shape.SizeX, 0.2) * SCALE * 0.5
    ctx.beginPath()
    ctx.rect(-hw, -hh, hw * 2, hh * 2)
    ctx.fill()
    ctx.stroke()
  }

  ctx.restore()

  ctx.fillStyle = 'rgba(240, 166, 110, 0.85)'
  ctx.font = '10px IBM Plex Mono, monospace'
  ctx.fillText(SHAPE_TYPE_LABELS[type] ?? 'Shape', center.x + 8, center.y - 10)
}
