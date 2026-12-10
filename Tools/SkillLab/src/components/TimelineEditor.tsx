import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { SkillClip, SkillConfigFile } from '../types/skill'
import {
  LOGIC_TRACKS,
  PRESENTATION_TRACKS,
  TRACK_META,
  clipEnd,
  skillDuration,
} from '../types/skill'

export type ClipRef = { side: 'logic' | 'presentation'; index: number }

interface Props {
  file: SkillConfigFile
  time: number
  selected: ClipRef | null
  showPresentation: boolean
  onSeek: (time: number) => void
  onSelect: (ref: ClipRef | null) => void
  onMoveClip: (ref: ClipRef, nextTime: number) => void
}

const PX_PER_SEC = 220
const MIN_WIDTH = 36

function tracksFor(showPresentation: boolean): number[] {
  return showPresentation ? [...LOGIC_TRACKS, ...PRESENTATION_TRACKS] : [...LOGIC_TRACKS]
}

export function TimelineEditor({
  file,
  time,
  selected,
  showPresentation,
  onSeek,
  onSelect,
  onMoveClip,
}: Props) {
  const laneRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const duration = Math.max(skillDuration(file), 1.2)
  const width = Math.max(duration * PX_PER_SEC + 80, 640)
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
    const step = duration > 2.5 ? 0.5 : 0.25
    for (let t = 0; t <= duration + 1e-6; t += step) list.push(Number(t.toFixed(3)))
    return list
  }, [duration])

  function timeFromClientX(trackId: number, clientX: number): number {
    const el = laneRefs.current.get(trackId)
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left + el.scrollLeft
    return Math.max(0, Math.min(duration, x / PX_PER_SEC))
  }

  function onLanePointerDown(trackId: number, e: ReactPointerEvent) {
    if ((e.target as HTMLElement).closest('.clip-block')) return
    onSelect(null)
    onSeek(timeFromClientX(trackId, e.clientX))
  }

  function startDrag(ref: ClipRef, clip: SkillClip, e: ReactPointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    onSelect(ref)
    const originX = e.clientX
    const originTime = clip.Time
    const move = (ev: PointerEvent) => {
      const delta = (ev.clientX - originX) / PX_PER_SEC
      const next = Math.max(0, Number((originTime + delta).toFixed(3)))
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

  return (
    <div className="panel-body" style={{ overflow: 'auto', flex: 1 }}>
      <div style={{ minWidth: width }}>
        <div className="ruler" style={{ width }}>
          {ticks.map((t) => (
            <div key={t} className="ruler-tick" style={{ left: t * PX_PER_SEC }}>
              {t.toFixed(2)}s
            </div>
          ))}
          <div className="playhead" style={{ left: time * PX_PER_SEC }} />
        </div>
        {tracks.map((trackId) => {
          const meta = TRACK_META[trackId]
          const clips = clipsByTrack.get(trackId) ?? []
          return (
            <div className="track-row" key={trackId}>
              <div className="track-label">
                <span className="track-swatch" style={{ background: meta.color }} />
                {meta.label}
              </div>
              <div
                className="track-lane"
                style={{ width }}
                ref={(el) => {
                  if (el) laneRefs.current.set(trackId, el)
                  else laneRefs.current.delete(trackId)
                }}
                onPointerDown={(e) => onLanePointerDown(trackId, e)}
              >
                {clips.map(({ clip, ref }, order) => {
                    const left = clip.Time * PX_PER_SEC
                    const w = Math.max((clipEnd(clip) - clip.Time) * PX_PER_SEC, MIN_WIDTH)
                    const isSelected =
                      selected?.side === ref.side && selected.index === ref.index
                    return (
                      <div
                        key={`${ref.side}-${ref.index}`}
                        className={`clip-block${isSelected ? ' selected' : ''}`}
                        style={{
                          left,
                          width: w,
                          background: `color-mix(in srgb, ${meta.color} 42%, #12171f)`,
                          borderColor: meta.color,
                          zIndex: isSelected ? 4 : order + 1,
                        }}
                        title={`${clip.Key} @ ${clip.Time.toFixed(2)}s`}
                        onPointerDown={(e) => startDrag(ref, clip, e)}
                      >
                        {clip.Key || `T${clip.Track}`}
                      </div>
                    )
                  })}
                <div className="playhead" style={{ left: time * PX_PER_SEC }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
