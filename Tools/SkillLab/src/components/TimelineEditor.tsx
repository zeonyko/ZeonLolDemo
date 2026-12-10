import {
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import {
  LOGIC_TRACKS,
  PRESENTATION_TRACKS,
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
  onSeek: (time: number) => void
  onSelect: (ref: ClipRef | null) => void
  onMoveClip: (ref: ClipRef, nextTime: number) => void
  onResizeClip: (ref: ClipRef, nextDuration: number) => void
}

const MIN_WIDTH = 20
const SNAP = 0.05

function tracksFor(showPresentation: boolean): number[] {
  return showPresentation
    ? [...LOGIC_TRACKS, ...PRESENTATION_TRACKS]
    : [...LOGIC_TRACKS]
}

function snapTime(t: number): number {
  return Math.max(0, Number((Math.round(t / SNAP) * SNAP).toFixed(3)))
}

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
  onSeek,
  onSelect,
  onMoveClip,
  onResizeClip,
}: Props) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [pxPerSec, setPxPerSec] = useState(240)
  const duration = Math.max(skillDuration(file), 1.2)
  const width = Math.max(duration * pxPerSec + 120, 720)
  const tracks = tracksFor(showPresentation)

  const clipsByTrack = useMemo(() => {
    const map = new Map<number, Array<{ clip: SkillClip; ref: ClipRef }>>()
    for (const track of tracks) map.set(track, [])
    file.Logic.Clips.forEach((clip, index) => {
      const list = map.get(clip.Track)
      if (list) list.push({ clip, ref: { side: 'logic', index } })
    })
    if (showPresentation) {
      ;(file.Presentation?.Clips ?? []).forEach((clip, index) => {
        const list = map.get(clip.Track)
        if (list) list.push({ clip, ref: { side: 'presentation', index } })
      })
    }
    return map
  }, [file, showPresentation, tracks])

  const ticks = useMemo(() => {
    const list: number[] = []
    const step = pxPerSec >= 280 ? 0.1 : pxPerSec >= 180 ? 0.25 : 0.5
    for (let t = 0; t <= duration + 1e-6; t += step) {
      list.push(Number(t.toFixed(3)))
    }
    return list
  }, [duration, pxPerSec])

  function onWheel(e: ReactWheelEvent) {
    if (!(e.ctrlKey || e.metaKey)) return
    e.preventDefault()
    const factor = e.deltaY > 0 ? 0.9 : 1.1
    setPxPerSec((v) =>
      Math.min(640, Math.max(80, Number((v * factor).toFixed(1)))),
    )
  }

  function startPan(e: ReactPointerEvent) {
    if (e.button !== 1 && !(e.button === 0 && e.altKey)) return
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
    return snapTime((clientX - rect.left) / pxPerSec)
  }

  function onLanePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('.clip-block')) return
    if (e.button === 1 || e.altKey) return
    onSelect(null)
    onSeek(timeFromX(e.clientX, e.currentTarget))
  }

  function startDrag(ref: ClipRef, clip: SkillClip, e: ReactPointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    onSelect(ref)
    const originX = e.clientX
    const originTime = clip.Time
    const move = (ev: PointerEvent) => {
      const next = snapTime(originTime + (ev.clientX - originX) / pxPerSec)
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
        snapTime(originDur + (ev.clientX - originX) / pxPerSec),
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

  return (
    <div className="timeline-shell">
      <div className="timeline-hint">
        Ctrl+滚轮缩放 · Alt/中键拖动画布 · 拖 Clip 改时 · 拖右缘改时长 · 吸附{' '}
        {SNAP}s
      </div>
      <div
        className="panel-body timeline-scroll"
        ref={scrollerRef}
        style={{ overflow: 'auto', flex: 1 }}
        onWheel={onWheel}
        onPointerDown={startPan}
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
          {tracks.map((trackId) => {
            const meta = TRACK_META[trackId]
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
                    const laneIndex = lanes.laneOf.get(refKey(ref)) ?? 0
                    return (
                      <div
                        key={refKey(ref)}
                        className={`clip-block${isSelected ? ' selected' : ''}`}
                        style={{
                          left,
                          width: w,
                          top: 6 + laneIndex * 28,
                          background: `color-mix(in srgb, ${meta.color} 42%, #12171f)`,
                          borderColor: meta.color,
                          zIndex: isSelected ? 8 : 1 + laneIndex,
                        }}
                        title={`${clip.Key} @ ${clip.Time.toFixed(2)}s · ${clip.Duration}s`}
                        onPointerDown={(e) => startDrag(ref, clip, e)}
                      >
                        <span className="clip-label">
                          {clip.Key || `T${clip.Track}`}
                        </span>
                        <span
                          className="clip-resize"
                          onPointerDown={(e) => startResize(ref, clip, e)}
                        />
                      </div>
                    )
                  })}
                  <div className="playhead" style={{ left: time * pxPerSec }} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <OverlapPicker
        file={file}
        selected={selected}
        showPresentation={showPresentation}
        onSelect={onSelect}
        onSeek={onSeek}
      />
    </div>
  )
}

function OverlapPicker({
  file,
  selected,
  showPresentation,
  onSelect,
  onSeek,
}: {
  file: SkillConfigFile
  selected: ClipRef | null
  showPresentation: boolean
  onSelect: (ref: ClipRef | null) => void
  onSeek: (t: number) => void
}) {
  const items: Array<{ clip: SkillClip; ref: ClipRef }> = []
  file.Logic.Clips.forEach((clip, index) =>
    items.push({ clip, ref: { side: 'logic', index } }),
  )
  if (showPresentation) {
    ;(file.Presentation?.Clips ?? []).forEach((clip, index) =>
      items.push({ clip, ref: { side: 'presentation', index } }),
    )
  }
  items.sort((a, b) => a.clip.Time - b.clip.Time)

  return (
    <div className="clip-picker">
      <span className="clip-picker-label">Clip 列表</span>
      <div className="clip-picker-row">
        {items.map(({ clip, ref }) => {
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
  )
}
