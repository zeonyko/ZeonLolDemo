import { useEffect, useRef, useState } from 'react'
import {
  FACTION_COLOR,
  FACTION_LABEL,
  createSandboxUnit,
  defaultPreviewOverlays,
  type PreviewOverlayFlags,
  type SandboxFrame,
  type SandboxModel,
  type SandboxUnit,
} from '../sim/sandbox'
import { TARGET_TYPE_LABELS } from '../types/skill'

interface Props {
  model: SandboxModel
  frame: SandboxFrame
  units: SandboxUnit[]
  onUnitsChange: (units: SandboxUnit[]) => void
  facing: number
  autoAim: boolean
  playing?: boolean
  /** 技能轴外的余波秒数（Buff/弹道收尾，不改 scrubber） */
  aftermath?: number
  lockedTargetId: string | null
  onFacingChange: (facing: number) => void
  onAutoAimChange: (auto: boolean) => void
  onLockTarget: (id: string | null) => void
}

const BASE_SCALE = 34
const MIN_SCALE = 2.5
const MAX_SCALE = 160
const MOVE_STEP = 0.35
const TURN_STEP = Math.PI / 16

export function Preview2D({
  model,
  frame,
  units,
  onUnitsChange,
  facing,
  autoAim,
  playing = false,
  aftermath = 0,
  lockedTargetId,
  onFacingChange,
  onAutoAimChange,
  onLockTarget,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const unitDragRef = useRef<{ id: string } | null>(null)
  const panDragRef = useRef<{ lastX: number; lastY: number } | null>(null)
  const aimDragRef = useRef(false)
  const viewRef = useRef({ panX: 0, panY: 0, scale: BASE_SCALE })
  const drawRef = useRef<() => void>(() => {})
  const zoomLabelRef = useRef<HTMLSpanElement>(null)
  const unitsRef = useRef(units)
  const facingRef = useRef(facing)
  const [selectedId, setSelectedId] = useState<string | null>('caster')
  const [focused, setFocused] = useState(false)
  const [overlays, setOverlays] = useState<PreviewOverlayFlags>(() =>
    defaultPreviewOverlays(model),
  )
  const overlaysRef = useRef(overlays)
  overlaysRef.current = overlays

  useEffect(() => {
    setOverlays(defaultPreviewOverlays(model))
  }, [model.skillId, model.castRange, model.allowedTargets, model.hasShapeHits, model.hasAreaSpawns, model.hasProjectiles])

  unitsRef.current = units
  facingRef.current = facing

  function syncZoomLabel() {
    const el = zoomLabelRef.current
    if (el)
      el.textContent = `${Math.round((viewRef.current.scale / BASE_SCALE) * 100)}%`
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

      drawGrid(ctx, w, h, viewRef.current.panX, viewRef.current.panY, scale)

      const caster = frame.units.find((u) => u.id === frame.casterId)
      const casterPos = screenOf(caster?.x ?? 0, caster?.y ?? 0)

      const ov = overlaysRef.current

      // 施法距离：能否放技能（CastRange），不是判定体
      if (ov.castRange) {
        drawCastRange(
          ctx,
          casterPos.x,
          casterPos.y,
          frame.castRange || model.castRange,
          scale,
          frame.facing,
        )
      }

      // 方向技：朝向命中走廊（宽 = 子弹 Width），方便摆目标
      if (model.needsAimDirection && caster && ov.castRange) {
        const corridorLen = Math.max(frame.castRange || model.castRange, 4)
        const corridorW =
          frame.projectiles[0]?.width ?? model.projectileWidth
        drawAimCorridor(
          ctx,
          screenOf,
          caster.x,
          caster.y,
          frame.facing,
          corridorLen,
          corridorW,
          scale,
        )
      }

      // 区域：持续场，跟瞬间判定体分开
      if (ov.areas) {
        for (const area of frame.areas) {
          const p = screenOf(area.x, area.y)
          const life =
            1 -
            (frame.time - area.bornAt) /
              Math.max(area.expiresAt - area.bornAt, 0.01)
          ctx.beginPath()
          ctx.fillStyle = `rgba(201, 162, 39, ${0.12 + life * 0.16})`
          ctx.strokeStyle = `rgba(201, 162, 39, ${0.55 + life * 0.35})`
          ctx.lineWidth = 1.5
          ctx.arc(p.x, p.y, Math.max(area.radius, 0.3) * scale, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.font = '10px IBM Plex Sans, sans-serif'
          ctx.fillStyle = 'rgba(232, 238, 247, 0.85)'
          ctx.textAlign = 'center'
          ctx.fillText(area.name, p.x, p.y - area.radius * scale - 6)
          ctx.textAlign = 'start'
        }
      }

      // 判定体 / 索敌半径：只在 Hit 时刻出现
      if (ov.hitShapes || ov.searchRadius) {
        for (const active of frame.activeShapes) {
          if (!caster) continue
          const search = active.hit.Anchor?.SearchRadius ?? 0
          if (ov.searchRadius && search > 0) {
            ctx.beginPath()
            ctx.strokeStyle = 'rgba(110, 168, 254, 0.45)'
            ctx.setLineDash([3, 5])
            ctx.arc(casterPos.x, casterPos.y, search * scale, 0, Math.PI * 2)
            ctx.stroke()
            ctx.setLineDash([])
          }
          if (ov.hitShapes) {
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
        }
      }

      if (ov.projectiles) {
        for (const p of frame.projectiles) {
          drawProjectile(ctx, screenOf, p, scale, frame.time)
        }
      }

      // 站位幽灵：播放中位移后仍显示你摆的布局点
      if (frame.time > 0.02) {
        for (const home of frame.placement) {
          const live = frame.units.find((u) => u.id === home.id)
          if (!live) continue
          if (Math.hypot(live.x - home.x, live.y - home.y) < 0.08) continue
          const g = screenOf(home.x, home.y)
          drawPlacementGhost(ctx, g.x, g.y, FACTION_COLOR[home.faction])
        }
      }

      for (const unit of frame.units) {
        const s = screenOf(unit.x, unit.y)
        const flashing = frame.flashes.some(
          (f) =>
            f.unitId === unit.id &&
            f.kind !== 'capped' &&
            frame.time - f.at < 0.18,
        )
        const selected = selectedId === unit.id
        const locked = lockedTargetId === unit.id
        drawUnit(ctx, s.x, s.y, unit, flashing, selected)
        if (locked && model.isSingleTarget) {
          drawLockRing(ctx, s.x, s.y)
        }
        if (unit.id === frame.casterId) {
          drawFacingArrow(ctx, s.x, s.y, frame.facing, scale)
        }
        const unitBuffs = frame.buffs.filter((b) => b.unitId === unit.id)
        if (unitBuffs.length) {
          ctx.font = '10px IBM Plex Mono, monospace'
          ctx.textAlign = 'center'
          unitBuffs.forEach((b, i) => {
            const remain = Math.max(0, b.until - frame.time)
            const label = `${b.name} ${remain.toFixed(1)}s`
            const tw = ctx.measureText(label).width
            const top = s.y - 34 - i * 16
            ctx.fillStyle = 'rgba(11,14,19,0.86)'
            ctx.fillRect(s.x - tw / 2 - 4, top - 10, tw + 8, 14)
            ctx.strokeStyle = FACTION_COLOR[unit.faction]
            ctx.strokeRect(s.x - tw / 2 - 4, top - 10, tw + 8, 14)
            ctx.fillStyle = remain < 0.35 ? '#ffd36a' : '#e8eef7'
            ctx.fillText(label, s.x, top)
          })
          ctx.textAlign = 'start'
        }
      }

      if (ov.damageFloat) {
        for (const flash of frame.flashes) {
          drawDamageFloat(ctx, screenOf, flash, frame.time)
        }
      }

      const range = frame.castRange || model.castRange
      const liveBullets = frame.projectiles.filter((p) => !p.impacted).length
      const deg = ((frame.facing * 180) / Math.PI).toFixed(0)
      const targetLabel =
        TARGET_TYPE_LABELS[model.allowedTargets] ?? `T${model.allowedTargets}`
      const aimLabel = model.isSingleTarget
        ? `锁敌${lockedTargetId ? ` · ${lockedTargetId}` : ' · 未选'}`
        : model.needsAimDirection
          ? '方向瞄准'
          : targetLabel
      ctx.fillStyle = 'rgba(11, 14, 19, 0.78)'
      ctx.fillRect(10, 10, 260, 88)
      ctx.strokeStyle = '#2a3444'
      ctx.strokeRect(10, 10, 260, 88)
      ctx.font = '11px IBM Plex Mono, monospace'
      ctx.fillStyle = '#8b98ab'
      ctx.fillText(`${model.name} · ${aimLabel}`, 18, 28)
      ctx.fillStyle = '#3dd6c6'
      ctx.fillText(`t = ${frame.time.toFixed(2)}s`, 18, 46)
      ctx.fillStyle = '#e8eef7'
      const pastLogic = aftermath > 1e-3
      ctx.fillText(
        pastLogic ? `余波 +${aftermath.toFixed(1)}s` : frame.lastKey || '—',
        118,
        46,
      )
      ctx.fillStyle = '#8b98ab'
      ctx.fillText(
        `射程 ${range.toFixed(1)} · 子弹 ${liveBullets}` +
          (frame.buffs.length
            ? ` · Buff ${frame.buffs.length}`
            : ''),
        18,
        64,
      )
      ctx.fillStyle = autoAim ? '#8b98ab' : '#3dd6c6'
      ctx.fillText(
        autoAim ? `朝向 自动 · ${deg}°` : `朝向 手动 · ${deg}°`,
        18,
        82,
      )
      if (playing) {
        ctx.fillStyle = 'rgba(61, 214, 198, 0.9)'
        ctx.fillText('播放中 · 站位布局已锁定保存', 18, h - 14)
      }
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
      let bestDist = 0.5
      for (const u of unitsRef.current) {
        const d = Math.hypot(u.x - world.x, u.y - world.y)
        if (d < bestDist) {
          best = u
          bestDist = d
        }
      }
      return best
    }

    const aimToward = (sx: number, sy: number) => {
      const caster = unitsRef.current.find((u) => u.faction === 'self')
      if (!caster) return
      const world = toWorld(sx, sy, canvas.clientWidth, canvas.clientHeight)
      const next = Math.atan2(world.y - caster.y, world.x - caster.x)
      onAutoAimChange(false)
      onFacingChange(next)
    }

    const onDown = (e: PointerEvent) => {
      canvas.focus()
      setFocused(true)

      // Unity：中键拖动画布
      if (e.button === 1) {
        e.preventDefault()
        panDragRef.current = { lastX: e.clientX, lastY: e.clientY }
        unitDragRef.current = null
        aimDragRef.current = false
        canvas.setPointerCapture(e.pointerId)
        canvas.classList.add('panning')
        return
      }

      const rect = canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top

      // 右键：方向技改朝向（弹道跟着飞）；锁敌技也可预览转身
      if (e.button === 2) {
        e.preventDefault()
        aimDragRef.current = true
        setSelectedId('caster')
        aimToward(sx, sy)
        canvas.setPointerCapture(e.pointerId)
        return
      }

      if (e.button !== 0) return

      const unit = hitTest(sx, sy)
      if (unit) {
        setSelectedId(unit.id)
        // 普攻/单体：点敌军即锁定目标
        if (model.isSingleTarget && unit.faction !== 'self') {
          onLockTarget(unit.id)
        }
        if (e.shiftKey && unit.faction !== 'self') {
          const order: SandboxUnit['faction'][] = ['enemy', 'ally', 'neutral']
          const idx = order.indexOf(unit.faction)
          const next = order[(idx + 1) % order.length]
          onUnitsChange(
            unitsRef.current.map((u) =>
              u.id === unit.id
                ? { ...u, faction: next, label: nextLabel(next, u) }
                : u,
            ),
          )
          return
        }
        // 任意单位（含施法者）可拖动
        unitDragRef.current = { id: unit.id }
        canvas.setPointerCapture(e.pointerId)
        return
      }

      // 点空白：把当前选中单位瞬移过去（RTS 点地移动）
      const moveId = selectedId ?? 'caster'
      const world = toWorld(sx, sy, canvas.clientWidth, canvas.clientHeight)
      setSelectedId(moveId)
      onUnitsChange(
        unitsRef.current.map((u) =>
          u.id === moveId ? { ...u, x: world.x, y: world.y } : u,
        ),
      )
      // 施法者点地时顺带朝向落点（仍可右键细调）
      if (moveId === 'caster' || moveId === frame.casterId) {
        const caster = unitsRef.current.find((u) => u.id === moveId)
        if (caster) {
          onAutoAimChange(false)
          onFacingChange(Math.atan2(world.y - caster.y, world.x - caster.x))
        }
      }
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
      const rect = canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      if (aimDragRef.current) {
        aimToward(sx, sy)
        return
      }
      if (!unitDragRef.current) return
      const world = toWorld(sx, sy, canvas.clientWidth, canvas.clientHeight)
      onUnitsChange(
        unitsRef.current.map((u) =>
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
      aimDragRef.current = false
      unitDragRef.current = null
    }

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1 || e.button === 2) e.preventDefault()
    }
    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault()
    }
    const onContextMenu = (e: Event) => e.preventDefault()
    const onLostCapture = () => {
      panDragRef.current = null
      unitDragRef.current = null
      aimDragRef.current = false
      canvas.classList.remove('panning')
    }

    const onWheel = (e: WheelEvent) => {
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
  }, [
    model,
    frame,
    onUnitsChange,
    onFacingChange,
    onAutoAimChange,
    onLockTarget,
    lockedTargetId,
    selectedId,
    autoAim,
    overlays,
  ])

  // WASD 移动选中单位 / QE 旋转施法者朝向
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing =
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      if (typing) return
      if (!focused && document.activeElement !== canvasRef.current) return

      const key = e.key.toLowerCase()
      const caster = unitsRef.current.find((u) => u.faction === 'self')
      const selected =
        unitsRef.current.find((u) => u.id === selectedId) ?? caster
      if (!selected) return

      if (key === 'q') {
        e.preventDefault()
        onAutoAimChange(false)
        onFacingChange(facingRef.current + TURN_STEP)
        setSelectedId('caster')
        return
      }
      if (key === 'e') {
        e.preventDefault()
        onAutoAimChange(false)
        onFacingChange(facingRef.current - TURN_STEP)
        setSelectedId('caster')
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selected.faction === 'self') return
        e.preventDefault()
        const id = selected.id
        onUnitsChange(unitsRef.current.filter((u) => u.id !== id))
        setSelectedId('caster')
        if (lockedTargetId === id) onLockTarget(null)
        return
      }

      let dx = 0
      let dy = 0
      if (key === 'w' || key === 'arrowup') dy = MOVE_STEP
      if (key === 's' || key === 'arrowdown') dy = -MOVE_STEP
      if (key === 'a' || key === 'arrowleft') dx = -MOVE_STEP
      if (key === 'd' || key === 'arrowright') dx = MOVE_STEP
      if (dx === 0 && dy === 0) return
      e.preventDefault()

      // 相对朝向移动（施法者）；其它单位世界轴移动
      if (selected.faction === 'self') {
        const f = facingRef.current
        const wx = Math.cos(f) * dy + Math.cos(f - Math.PI / 2) * dx
        const wy = Math.sin(f) * dy + Math.sin(f - Math.PI / 2) * dx
        onUnitsChange(
          unitsRef.current.map((u) =>
            u.id === selected.id ? { ...u, x: u.x + wx, y: u.y + wy } : u,
          ),
        )
      } else {
        onUnitsChange(
          unitsRef.current.map((u) =>
            u.id === selected.id ? { ...u, x: u.x + dx, y: u.y + dy } : u,
          ),
        )
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    focused,
    selectedId,
    lockedTargetId,
    onUnitsChange,
    onFacingChange,
    onAutoAimChange,
    onLockTarget,
  ])

  function resetView() {
    viewRef.current = { panX: 0, panY: 0, scale: BASE_SCALE }
    syncZoomLabel()
    drawRef.current()
  }

  function fitToRange() {
    const parent = wrapRef.current
    if (!parent) return
    const range = Math.max(frame.castRange || model.castRange || 1, 2)
    const view = Math.min(parent.clientWidth, parent.clientHeight)
    // 整圈攻击距离 + 边距都落入视野
    const next = Math.min(
      MAX_SCALE,
      Math.max(MIN_SCALE, (view * 0.38) / range),
    )
    viewRef.current = { panX: 0, panY: 0, scale: Number(next.toFixed(2)) }
    syncZoomLabel()
    drawRef.current()
  }

  function resetSandbox() {
    onUnitsChange(
      model.baseUnits.map((u) => ({ ...u })),
    )
    onAutoAimChange(true)
    onFacingChange(0)
    setSelectedId('caster')
  }

  function addUnit(faction: 'enemy' | 'ally' | 'neutral') {
    if (playing) return
    const caster = units.find((u) => u.faction === 'self')
    const next = createSandboxUnit(units, faction, caster)
    onUnitsChange([...units, next])
    setSelectedId(next.id)
    canvasRef.current?.focus()
  }

  function removeSelectedUnit() {
    if (playing) return
    if (!selectedId || selectedId === 'caster') return
    const next = units.filter((u) => u.id !== selectedId)
    if (next.length === units.length) return
    onUnitsChange(next)
    setSelectedId('caster')
    if (lockedTargetId === selectedId) onLockTarget(null)
  }

  function toggleOverlay(key: keyof PreviewOverlayFlags) {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const castUseful = model.castRange > 0 && model.allowedTargets !== 0

  return (
    <div className="subpanel preview-subpanel">
      <div className="preview-toolbar">
        <div className="faction-legend compact">
          {(['enemy', 'ally', 'neutral', 'self'] as const).map((f) => (
            <span key={f} className="legend-item">
              <i style={{ background: FACTION_COLOR[f] }} />
              {FACTION_LABEL[f]}
            </span>
          ))}
        </div>
        <div className="preview-overlay-toggles" title="按技能语义分层显示">
          <label
            className={`preview-check${castUseful ? '' : ' dimmed'}`}
            title="CastRange：能不能放出去。自身技 / 射程0 默认关"
          >
            <input
              type="checkbox"
              checked={overlays.castRange}
              onChange={() => toggleOverlay('castRange')}
            />
            施法距离
          </label>
          <label
            className={`preview-check${model.hasShapeHits ? '' : ' dimmed'}`}
            title="ShapeHits：Hit 时刻打谁/打哪里，跟施法圈不是一回事"
          >
            <input
              type="checkbox"
              checked={overlays.hitShapes}
              disabled={!model.hasShapeHits}
              onChange={() => toggleOverlay('hitShapes')}
            />
            判定体
          </label>
          <label
            className={`preview-check${model.hasAreaSpawns ? '' : ' dimmed'}`}
            title="AreaSpawns：持续场"
          >
            <input
              type="checkbox"
              checked={overlays.areas}
              disabled={!model.hasAreaSpawns}
              onChange={() => toggleOverlay('areas')}
            />
            区域
          </label>
          <label
            className={`preview-check${model.hasProjectiles ? '' : ' dimmed'}`}
            title="ProjectileSpawns：飞行子弹"
          >
            <input
              type="checkbox"
              checked={overlays.projectiles}
              disabled={!model.hasProjectiles}
              onChange={() => toggleOverlay('projectiles')}
            />
            子弹
          </label>
          <label
            className="preview-check"
            title="命中结算后的掉血飘字"
          >
            <input
              type="checkbox"
              checked={overlays.damageFloat}
              onChange={() => toggleOverlay('damageFloat')}
            />
            命中飘字
          </label>
        </div>
        <span
          className={`preview-aim-mode ${model.isSingleTarget ? 'lock' : model.needsAimDirection ? 'dir' : ''}`}
          title={
            model.isSingleTarget
              ? '普攻/单体：点敌军锁定，子弹追目标'
              : model.needsAimDirection
                ? '方向技：右键改朝向，子弹沿朝向飞'
                : '自身技'
          }
        >
          {model.isSingleTarget
            ? '瞄准 · 锁敌'
            : model.needsAimDirection
              ? '瞄准 · 方向'
              : '瞄准 · 自身'}
        </span>
        <label className="preview-check">
          <input
            type="checkbox"
            checked={autoAim}
            onChange={(e) => onAutoAimChange(e.target.checked)}
          />
          {model.needsAimDirection ? '朝向跟敌军' : '自动朝向锁敌'}
        </label>
        <button
          type="button"
          className={selectedId === 'caster' ? 'primary' : undefined}
          onClick={() => {
            setSelectedId('caster')
            canvasRef.current?.focus()
          }}
        >
          选中施法者
        </button>
        <div className="preview-add-units" title="向场景追加测试单位">
          <button
            type="button"
            className="ghost"
            disabled={playing}
            onClick={() => addUnit('enemy')}
          >
            +敌军
          </button>
          <button
            type="button"
            className="ghost"
            disabled={playing}
            onClick={() => addUnit('ally')}
          >
            +友军
          </button>
          <button
            type="button"
            className="ghost"
            disabled={playing}
            onClick={() => addUnit('neutral')}
          >
            +中立
          </button>
          <button
            type="button"
            className="ghost"
            disabled={
              playing ||
              !selectedId ||
              selectedId === 'caster' ||
              !units.some((u) => u.id === selectedId)
            }
            title="删除当前选中的非施法者单位"
            onClick={removeSelectedUnit}
          >
            删单位
          </button>
        </div>
        <span className="preview-zoom-readout" ref={zoomLabelRef}>
          100%
        </span>
        <button type="button" className="ghost" onClick={fitToRange}>
          适配射程
        </button>
        <button type="button" className="ghost" onClick={resetView}>
          复位视角
        </button>
        <button type="button" className="ghost" onClick={resetSandbox}>
          重置站位
        </button>
        <span className="legend-tip">
          {model.isSingleTarget
            ? '点敌军锁定 · 子弹追目标（与朝向无关）'
            : model.needsAimDirection
              ? '右键改朝向 · 子弹沿朝向飞'
              : '点地移动 · 右键瞄准'}
          {playing ? ' · 播放中布局锁定' : ''}
        </span>
      </div>
      <div
        className={`preview-canvas-wrap${focused ? ' focused' : ''}`}
        ref={wrapRef}
        onPointerEnter={() => {
          canvasRef.current?.focus()
          setFocused(true)
        }}
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>
    </div>
  )
}

function drawPlacementGhost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
) {
  ctx.beginPath()
  ctx.strokeStyle = color
  ctx.globalAlpha = 0.35
  ctx.setLineDash([3, 3])
  ctx.arc(x, y, 10, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1
  ctx.fillStyle = color
  ctx.globalAlpha = 0.2
  ctx.beginPath()
  ctx.arc(x, y, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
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

  ctx.strokeStyle = 'rgba(61, 214, 198, 0.25)'
  ctx.beginPath()
  ctx.moveTo(originX, 0)
  ctx.lineTo(originX, h)
  ctx.moveTo(0, originY)
  ctx.lineTo(w, originY)
  ctx.stroke()
}

function drawCastRange(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  range: number,
  scale: number,
  facing: number,
) {
  if (range <= 0) return
  const r = range * scale
  ctx.beginPath()
  ctx.fillStyle = 'rgba(61, 214, 198, 0.08)'
  ctx.strokeStyle = 'rgba(61, 214, 198, 0.75)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([6, 5])
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([])

  const tipX = cx + Math.cos(facing) * r
  const tipY = cy - Math.sin(facing) * r
  ctx.beginPath()
  ctx.strokeStyle = 'rgba(61, 214, 198, 0.45)'
  ctx.moveTo(cx, cy)
  ctx.lineTo(tipX, tipY)
  ctx.stroke()

  ctx.fillStyle = 'rgba(61, 214, 198, 0.95)'
  ctx.font = 'bold 11px IBM Plex Sans, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`攻击距离 ${range.toFixed(1)}`, tipX, tipY - 8)
  ctx.textAlign = 'start'
}

function drawLockRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
) {
  ctx.beginPath()
  ctx.strokeStyle = '#ffd36a'
  ctx.lineWidth = 2
  ctx.setLineDash([4, 3])
  ctx.arc(x, y, 16, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 1
  ctx.font = '9px IBM Plex Sans, sans-serif'
  ctx.fillStyle = '#ffd36a'
  ctx.textAlign = 'center'
  ctx.fillText('LOCK', x, y - 20)
  ctx.textAlign = 'start'
}

function drawAimCorridor(
  ctx: CanvasRenderingContext2D,
  screenOf: (x: number, y: number) => { x: number; y: number },
  ox: number,
  oy: number,
  facing: number,
  length: number,
  width: number,
  scale: number,
) {
  const dirX = Math.cos(facing)
  const dirY = Math.sin(facing)
  const half = Math.max(width, 0.2) * 0.5
  const latX = -dirY
  const latY = dirX
  const tipX = ox + dirX * length
  const tipY = oy + dirY * length
  const corners = [
    screenOf(ox + latX * half, oy + latY * half),
    screenOf(tipX + latX * half, tipY + latY * half),
    screenOf(tipX - latX * half, tipY - latY * half),
    screenOf(ox - latX * half, oy - latY * half),
  ]
  ctx.beginPath()
  ctx.moveTo(corners[0].x, corners[0].y)
  for (let i = 1; i < corners.length; i += 1) {
    ctx.lineTo(corners[i].x, corners[i].y)
  }
  ctx.closePath()
  ctx.fillStyle = 'rgba(61, 214, 198, 0.08)'
  ctx.strokeStyle = 'rgba(61, 214, 198, 0.42)'
  ctx.setLineDash([6, 4])
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([])
  void scale
}

function drawFacingArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  scale: number,
) {
  const len = Math.max(22, scale * 0.7)
  const tipX = x + Math.cos(facing) * len
  const tipY = y - Math.sin(facing) * len
  ctx.beginPath()
  ctx.strokeStyle = '#3dd6c6'
  ctx.lineWidth = 2
  ctx.moveTo(x, y)
  ctx.lineTo(tipX, tipY)
  ctx.stroke()
  ctx.lineWidth = 1
  ctx.save()
  ctx.translate(tipX, tipY)
  ctx.rotate(-facing)
  ctx.fillStyle = '#3dd6c6'
  ctx.beginPath()
  ctx.moveTo(6, 0)
  ctx.lineTo(-4, 4)
  ctx.lineTo(-4, -4)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  screenOf: (x: number, y: number) => { x: number; y: number },
  p: {
    name: string
    x0: number
    y0: number
    x1: number
    y1: number
    x: number
    y: number
    progress: number
    width: number
    impacted: boolean
    impactAt: number
    bornAt: number
  },
  scale: number,
  time: number,
) {
  const a = screenOf(p.x0, p.y0)
  const b = screenOf(p.x1, p.y1)
  const cur = screenOf(p.x, p.y)

  ctx.beginPath()
  ctx.strokeStyle = 'rgba(240, 166, 110, 0.28)'
  ctx.setLineDash([4, 4])
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
  ctx.setLineDash([])

  if (!p.impacted) {
    const trail = screenOf(
      p.x - (p.x1 - p.x0) * 0.08,
      p.y - (p.y1 - p.y0) * 0.08,
    )
    const grad = ctx.createLinearGradient(trail.x, trail.y, cur.x, cur.y)
    grad.addColorStop(0, 'rgba(240, 166, 110, 0)')
    grad.addColorStop(1, 'rgba(240, 166, 110, 0.95)')
    ctx.beginPath()
    ctx.strokeStyle = grad
    ctx.lineWidth = Math.max(2, p.width * scale)
    ctx.lineCap = 'round'
    ctx.moveTo(trail.x, trail.y)
    ctx.lineTo(cur.x, cur.y)
    ctx.stroke()
    ctx.lineWidth = 1
    ctx.lineCap = 'butt'

    const ang = Math.atan2(-(p.y1 - p.y0), p.x1 - p.x0)
    ctx.save()
    ctx.translate(cur.x, cur.y)
    ctx.rotate(ang)
    ctx.fillStyle = '#ffd29a'
    ctx.beginPath()
    ctx.moveTo(8, 0)
    ctx.lineTo(-5, 4)
    ctx.lineTo(-5, -4)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    ctx.font = '9px IBM Plex Sans, sans-serif'
    ctx.fillStyle = 'rgba(255, 210, 154, 0.9)'
    ctx.fillText(p.name, cur.x + 10, cur.y - 8)
  } else {
    const age = time - p.impactAt
    const alpha = Math.max(0, 1 - age / 0.18)
    const rad = (6 + age * 40) * (0.6 + scale / BASE_SCALE)
    ctx.beginPath()
    ctx.strokeStyle = `rgba(255, 122, 144, ${alpha})`
    ctx.fillStyle = `rgba(255, 122, 144, ${alpha * 0.25})`
    ctx.arc(b.x, b.y, rad, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

function drawDamageFloat(
  ctx: CanvasRenderingContext2D,
  screenOf: (x: number, y: number) => { x: number; y: number },
  flash: {
    amount: number
    at: number
    x: number
    y: number
    stack: number
    kind?: 'damage' | 'capped'
  },
  time: number,
) {
  const age = Math.max(0, time - flash.at)
  const life = Math.min(1, age / 0.95)
  const rise = 18 + life * 36 + flash.stack * 14
  const alpha = life < 0.15 ? life / 0.15 : Math.max(0, 1 - (life - 0.15) / 0.85)
  const s = screenOf(flash.x, flash.y)
  const x = s.x + 6 + flash.stack * 10
  const y = s.y - 10 - rise
  const capped = flash.kind === 'capped'
  const label = capped ? '人数上限' : `-${flash.amount}`

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = capped
    ? 'bold 11px IBM Plex Sans, sans-serif'
    : 'bold 15px IBM Plex Sans, sans-serif'
  ctx.textAlign = 'center'
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(11, 14, 19, 0.85)'
  ctx.strokeText(label, x, y)
  ctx.fillStyle = capped ? '#8b98ab' : '#ff7a90'
  ctx.fillText(label, x, y)
  ctx.textAlign = 'start'
  ctx.restore()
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
  selected: boolean,
) {
  const color = FACTION_COLOR[unit.faction]
  const radius = unit.faction === 'self' ? 11 : 9

  if (selected) {
    ctx.beginPath()
    ctx.strokeStyle = '#e8eef7'
    ctx.lineWidth = 2
    ctx.arc(x, y, radius + 5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 1
  }

  ctx.beginPath()
  ctx.fillStyle = flashing ? '#fff' : color
  ctx.arc(x, y, radius, 0, Math.PI * 2)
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

function shapeOrigin(
  casterX: number,
  casterY: number,
  facing: number,
  offsetX: number,
  offsetZ: number,
) {
  // 与 ShapeOverlap：origin + OffsetX*right + OffsetZ*dir
  const dirX = Math.cos(facing)
  const dirY = Math.sin(facing)
  const rightX = Math.sin(facing)
  const rightY = -Math.cos(facing)
  return {
    x: casterX + offsetX * rightX + offsetZ * dirX,
    y: casterY + offsetX * rightY + offsetZ * dirY,
  }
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
  const origin = shapeOrigin(
    casterX,
    casterY,
    facing,
    shape.OffsetX || 0,
    shape.OffsetZ || 0,
  )
  const anchor = toScreen(origin.x, origin.y)

  ctx.save()
  ctx.translate(anchor.x, anchor.y)
  // 屏幕 Y 向上为世界 -Y，朝向角需取反以对齐 forward→本地 +X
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
    // 盒子：从锚点沿朝向铺开 [0, SizeX]，侧向宽度 SizeY（非居中）
    const length = Math.max(shape.SizeX, 0.2) * scale
    const halfW = Math.max(shape.SizeY || shape.SizeX, 0.2) * scale * 0.5
    ctx.beginPath()
    ctx.rect(0, -halfW, length, halfW * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}
