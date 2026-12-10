import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import {
  TRACK_META,
  clipEnd,
  skillDuration,
} from '../types/skill'

export type { ClipRef }

interface Props {
  file: SkillConfigFile
  time: number
  selected: ClipRef | null
  showPresentation: boolean
  snapEnabled: boolean
  snapStep: number
  playing: boolean
  onTogglePlay: () => void
  onStop: () => void
  onSeek: (time: number) => void
  onSelect: (ref: ClipRef | null) => void
  onMoveClip: (ref: ClipRef, nextTime: number) => void
  onResizeClip: (ref: ClipRef, nextDuration: number) => void
  focusClipKey?: string | null
}

const MIN_WIDTH = 24
const MIN_ZOOM = 60
const MAX_ZOOM = 800

interface TrackGroup {
  id: string
  label: string
  tracks: number[]
}

/** 视觉分组：映射现有 Track，不改 JSON 语义 */
const LOGIC_GROUPS: TrackGroup[] = [
  { id: 'phase', label: 'Phase · 阶段 / Hit', tracks: [10] },
  { id: 'movement', label: 'Movement · 位移', tracks: [12] },
  { id: 'state', label: 'State · 可取消 / 可接招', tracks: [13, 14] },
]

const PRESENTATION_GROUPS: TrackGroup[] = [
  { id: 'anim', label: 'Animation · 动画', tracks: [0] },
  { id: 'vfx', label: 'VFX · 特效', tracks: [2] },
  { id: 'audio', label: 'Audio · 音频', tracks: [1] },
  { id: 'cam', label: 'Camera · 镜头', tracks: [3] },
  { id: 'hitstop', label: 'HitStop · 顿帧', tracks: [4] },
]

function refKey(ref: ClipRef): string {
  return `${ref.side}:${ref.index}`
}

function packLanes(
  items: Array<{ clip: SkillClip; ref: ClipRef }>,
): { maxLane: number; laneOf: Map<string, number> } {
  const laneOf = new Map<string, number>()
  const ends: number[] = []
  const sorted = [...items].sort(
    (a, b) => a.clip.Time - b.clip.Time || a.ref.index - b.ref.index,
  )
  for (const item of sorted) {
    let lane = 0
    while (lane < ends.length && ends[lane] > item.clip.Time + 1e-4) lane += 1
    ends[lane] = clipEnd(item.clip)
    laneOf.set(refKey(item.ref), lane)
  }
  return { maxLane: Math.max(1, ends.length), laneOf }
}

export function TimelineEditor({
  file,
  time,
  selected,
  showPresentation,
  snapEnabled,
  snapStep,
  playing,
  onTogglePlay,
  onStop,
  onSeek,
  onSelect,
  onMoveClip,
  onResizeClip,
  focusClipKey,
}: Props) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [pxPerSec, setPxPerSec] = useState(280)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const duration = Math.max(skillDuration(file), 1.2)
  const width = Math.max(duration * pxPerSec + 160, 800)

  const groups = useMemo(
    () =>
      showPresentation
        ? [...LOGIC_GROUPS, ...PRESENTATION_GROUPS]
        : LOGIC_GROUPS,
    [showPresentation],
  )

  const allClips = useMemo(() => {
    const items: Array<{ clip: SkillClip; ref: ClipRef }> = []
    file.Logic.Clips.forEach((clip, index) =>
      items.push({ clip, ref: { side: 'logic', index } }),
    )
    if (showPresentation) {
      ;(file.Presentation?.Clips ?? []).forEach((clip, index) =>
        items.push({ clip, ref: { side: 'presentation', index } }),
      )
    }
    return items
  }, [file, showPresentation])

  const clipsByTrack = useMemo(() => {
    const map = new Map<number, Array<{ clip: SkillClip; ref: ClipRef }>>()
    for (const g of groups) for (const t of g.tracks) map.set(t, [])
    for (const item of allClips) {
      const list = map.get(item.clip.Track)
      if (list) list.push(item)
    }
    return map
  }, [allClips, groups])

  const ticks = useMemo(() => {
    const list: number[] = []
    const step =
      pxPerSec >= 400 ? 0.05 : pxPerSec >= 220 ? 0.1 : pxPerSec >= 140 ? 0.25 : 0.5
    for (let t = 0; t <= duration + 1e-6; t += step) {
      list.push(Number(t.toFixed(3)))
    }
    return list
  }, [duration, pxPerSec])

  function snapValue(t: number, exclude?: ClipRef): number {
    let v = Math.max(0, t)
    if (!snapEnabled) return Number(v.toFixed(4))
    const grid = Math.round(v / snapStep) * snapStep
    let best = grid
    let bestDist = Math.abs(v - grid)
    for (const item of allClips) {
      if (
        exclude &&
        item.ref.side === exclude.side &&
        item.ref.index === exclude.index
      ) {
        continue
      }
      for (const edge of [item.clip.Time, clipEnd(item.clip)]) {
        const d = Math.abs(v - edge)
        if (d < bestDist && d <= snapStep * 1.25) {
          bestDist = d
          best = edge
        }
      }
    }
    return Number(best.toFixed(4))
  }

  function setZoom(next: number) {
    setPxPerSec(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)))
  }

  function zoomBy(factor: number) {
    setZoom(Number((pxPerSec * factor).toFixed(1)))
  }

  function fitZoom() {
    const el = scrollerRef.current
    const view = el?.clientWidth ?? 720
    const fitted = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (view - 100) / duration))
    setZoom(Number(fitted.toFixed(1)))
  }

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      // Ctrl/Meta + 滚轮：缩放；Shift + 滚轮：左右；普通滚轮：上下
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const factor = e.deltaY > 0 ? 0.88 : 1.14
        setPxPerSec((v) =>
          Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((v * factor).toFixed(1)))),
        )
        return
      }
      if (e.shiftKey) {
        e.preventDefault()
        el.scrollLeft += e.deltaY !== 0 ? e.deltaY : e.deltaX
        return
      }
      // 交给原生上下滚动；若浏览器把触控板横滑映射到 deltaX，顺带处理
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        el.scrollLeft += e.deltaX
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    if (!focusClipKey || !scrollerRef.current) return
    const [side, indexStr] = focusClipKey.split(':')
    const index = Number(indexStr)
    const clip =
      side === 'logic'
        ? file.Logic.Clips[index]
        : file.Presentation?.Clips?.[index]
    if (!clip) return
    const el = scrollerRef.current
    const left = clip.Time * pxPerSec - 80
    el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
  }, [focusClipKey, file, pxPerSec])

  function startPan(e: ReactPointerEvent) {
    if (e.button !== 1 && !(e.button === 0 && e.altKey) && e.button !== 2) return
    e.preventDefault()
    const el = scrollerRef.current
    if (!el) return
    const originX = e.clientX
    const originY = e.clientY
    const startLeft = el.scrollLeft
    const startTop = el.scrollTop
    const move = (ev: PointerEvent) => {
      el.scrollLeft = startLeft - (ev.clientX - originX)
      el.scrollTop = startTop - (ev.clientY - originY)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  function timeFromX(clientX: number, lane: HTMLElement): number {
    const rect = lane.getBoundingClientRect()
    return snapValue((clientX - rect.left) / pxPerSec)
  }

  function onLanePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('.clip-block')) return
    if (e.button === 1 || e.button === 2 || e.altKey) return
    onSelect(null)
    onSeek(timeFromX(e.clientX, e.currentTarget))
  }

  function startDrag(ref: ClipRef, clip: SkillClip, e: ReactPointerEvent) {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    onSelect(ref)
    const originX = e.clientX
    const originTime = clip.Time
    const move = (ev: PointerEvent) => {
      const next = snapValue(
        originTime + (ev.clientX - originX) / pxPerSec,
        ref,
      )
      onMoveClip(ref, next)
      onSeek(next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  function startResize(ref: ClipRef, clip: SkillClip, e: ReactPointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    onSelect(ref)
    const originX = e.clientX
    const originDur = Math.max(clip.Duration || 0.05, 0.05)
    const move = (ev: PointerEvent) => {
      const next = Math.max(
        0.05,
        snapValue(originDur + (ev.clientX - originX) / pxPerSec),
      )
      onResizeClip(ref, next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const selectedClip =
    selected &&
    (selected.side === 'logic'
      ? file.Logic.Clips[selected.index]
      : file.Presentation?.Clips?.[selected.index])

  return (
    <div className="timeline-shell">
      <div className="timeline-toolbar-bar">
        <div className="timeline-transport">
          <button type="button" className="primary" onClick={onTogglePlay}>
            {playing ? '暂停' : '播放'}
          </button>
          <button type="button" onClick={onStop}>
            停到开头
          </button>
          <span className="time-readout">
            {time.toFixed(3)}s / {duration.toFixed(2)}s
          </span>
        </div>
        <div className="timeline-zoombar">
          <span className="zoom-label">缩放</span>
          <button type="button" onClick={() => zoomBy(0.8)}>
            −
          </button>
          <input
            className="zoom-slider"
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={10}
            value={pxPerSec}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
          <button type="button" onClick={() => zoomBy(1.25)}>
            +
          </button>
          <span className="zoom-readout">{Math.round(pxPerSec)} px/s</span>
          <button type="button" onClick={fitZoom}>
            适配
          </button>
        </div>
        <span className="timeline-hint-inline">
          滚轮上下 · Shift+滚轮左右 · Ctrl+滚轮缩放 · 拖块改时
        </span>
      </div>

      <div
        className="panel-body timeline-scroll"
        ref={scrollerRef}
        style={{ overflow: 'auto', flex: 1 }}
        onPointerDown={startPan}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div style={{ minWidth: width }}>
          <div className="ruler" style={{ width }}>
            {ticks.map((t) => (
              <div
                key={t}
                className="ruler-tick"
                style={{ left: t * pxPerSec }}
              >
                {t.toFixed(2)}s
              </div>
            ))}
            <div className="playhead" style={{ left: time * pxPerSec }} />
          </div>

          {groups.map((group) => {
            const isCollapsed = !!collapsed[group.id]
            const tracks = group.tracks
            return (
              <div className="track-group" key={group.id}>
                <button
                  type="button"
                  className="track-group-head"
                  onClick={() =>
                    setCollapsed((c) => ({ ...c, [group.id]: !c[group.id] }))
                  }
                >
                  <span>{isCollapsed ? '▸' : '▾'}</span>
                  <strong>{group.label}</strong>
                </button>
                {!isCollapsed &&
                  tracks.map((trackId) => {
                    const meta = TRACK_META[trackId]
                    if (!meta) return null
                    const clips = clipsByTrack.get(trackId) ?? []
                    const lanes = packLanes(clips)
                    const laneHeight = Math.max(36, 10 + lanes.maxLane * 28)
                    return (
                      <div
                        className="track-row"
                        key={trackId}
                        style={{ minHeight: laneHeight }}
                      >
                        <div className="track-label">
                          <span
                            className="track-swatch"
                            style={{ background: meta.color }}
                          />
                          {meta.label}
                        </div>
                        <div
                          className="track-lane"
                          style={{ width, height: laneHeight }}
                          onPointerDown={onLanePointerDown}
                        >
                          {clips.map(({ clip, ref }) => {
                            const left = clip.Time * pxPerSec
                            const w = Math.max(
                              (clipEnd(clip) - clip.Time) * pxPerSec,
                              MIN_WIDTH,
                            )
                            const isSelected =
                              selected?.side === ref.side &&
                              selected.index === ref.index
                            const laneIndex =
                              lanes.laneOf.get(refKey(ref)) ?? 0
                            return (
                              <div
                                key={refKey(ref)}
                                className={`clip-block${isSelected ? ' selected' : ''}`}
                                style={{
                                  left,
                                  width: w,
                                  top: 6 + laneIndex * 28,
                                  background: `color-mix(in srgb, ${meta.color} 48%, #12171f)`,
                                  borderColor: meta.color,
                                  zIndex: isSelected ? 8 : 1 + laneIndex,
                                }}
                                title={`${clip.Key}\n${clip.Time.toFixed(3)}s · 时长 ${clip.Duration}s`}
                                onPointerDown={(e) => startDrag(ref, clip, e)}
                              >
                                <span className="clip-label">
                                  {clip.Key || `T${clip.Track}`}
                                </span>
                                <span className="clip-time-tag">
                                  {clip.Time.toFixed(2)}
                                </span>
                                <span
                                  className="clip-resize"
                                  onPointerDown={(e) =>
                                    startResize(ref, clip, e)
                                  }
                                />
                              </div>
                            )
                          })}
                          <div
                            className="playhead"
                            style={{ left: time * pxPerSec }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            )
          })}
        </div>
      </div>

      {selectedClip && selected && (
        <div className="timeline-selection-bar">
          <span>
            选中 · {selectedClip.Key || 'Clip'} · {selectedClip.Time.toFixed(3)}s
            → {(selectedClip.Time + (selectedClip.Duration || 0)).toFixed(3)}s ·
            时长 {selectedClip.Duration}s · Track {selectedClip.Track}
          </span>
        </div>
      )}

      <div className="clip-picker">
        <span className="clip-picker-label">Clip 快速定位</span>
        <div className="clip-picker-row">
          {[...allClips]
            .sort((a, b) => a.clip.Time - b.clip.Time)
            .map(({ clip, ref }) => {
              const active =
                selected?.side === ref.side && selected.index === ref.index
              return (
                <button
                  key={refKey(ref)}
                  type="button"
                  className={`clip-chip${active ? ' active' : ''}`}
                  onClick={() => {
                    onSelect(ref)
                    onSeek(clip.Time)
                  }}
                >
                  {clip.Time.toFixed(2)} {clip.Key || `T${clip.Track}`}
                </button>
              )
            })}
        </div>
      </div>
    </div>
  )
}
