import { useMemo } from 'react'
import { clipBlockColor } from '../lib/clipVisual'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import { skillDuration } from '../types/skill'

interface Props {
  file: SkillConfigFile
  time: number
  selected: ClipRef | null
  showPresentation: boolean
  /** 预览最大化时的精简条 */
  compact?: boolean
  onSeek: (time: number) => void
  onSelect: (ref: ClipRef | null) => void
}

function refKey(ref: ClipRef): string {
  return `${ref.side}:${ref.index}`
}

/** Clip 快速定位：预览最大化时置顶，平时夹在时间轴与场景之间 */
export function ClipQuickJump({
  file,
  time,
  selected,
  showPresentation,
  compact = false,
  onSeek,
  onSelect,
}: Props) {
  const duration = Math.max(skillDuration(file), 0.01)

  const clips = useMemo(() => {
    const items: Array<{ clip: SkillClip; ref: ClipRef }> = []
    file.Logic.Clips.forEach((clip, index) =>
      items.push({ clip, ref: { side: 'logic', index } }),
    )
    if (showPresentation) {
      ;(file.Presentation?.Clips ?? []).forEach((clip, index) =>
        items.push({ clip, ref: { side: 'presentation', index } }),
      )
    }
    return items.sort((a, b) => a.clip.Time - b.clip.Time || a.ref.index - b.ref.index)
  }, [file, showPresentation])

  function jumpRelative(dir: -1 | 1) {
    if (clips.length === 0) return
    const t = time + 1e-4 * dir
    let target = clips[0]
    if (dir > 0) {
      target =
        clips.find((c) => c.clip.Time > t) ?? clips[clips.length - 1]
    } else {
      for (let i = clips.length - 1; i >= 0; i -= 1) {
        if (clips[i].clip.Time < t - 1e-4) {
          target = clips[i]
          break
        }
      }
    }
    onSelect(target.ref)
    onSeek(target.clip.Time)
  }

  return (
    <div className={`clip-quick-jump${compact ? ' compact' : ''}`}>
      <div className="clip-quick-jump-head">
        <span className="clip-picker-label">
          {compact ? '精简时间轴 · Clip 定位' : 'Clip 快速定位'}
        </span>
        <div className="clip-quick-jump-nav">
          <button
            type="button"
            className="ghost"
            title="上一个 Clip"
            onClick={() => jumpRelative(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="ghost"
            title="下一个 Clip"
            onClick={() => jumpRelative(1)}
          >
            ›
          </button>
        </div>
        <label className="clip-mini-scrub" title="拖动跳转时间">
          <input
            type="range"
            min={0}
            max={duration}
            step={0.001}
            value={Math.min(time, duration)}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
          <span className="mono">{time.toFixed(2)}s</span>
        </label>
      </div>
      <div className="clip-picker-row">
        {clips.map(({ clip, ref }) => {
          const active =
            selected?.side === ref.side && selected.index === ref.index
          const passed = clip.Time <= time + 1e-4
          const color = clipBlockColor(clip, ref.side)
          return (
            <button
              key={refKey(ref)}
              type="button"
              className={`clip-chip${active ? ' active' : ''}${passed ? ' passed' : ''}`}
              style={{ borderColor: color }}
              onClick={() => {
                onSelect(ref)
                onSeek(clip.Time)
              }}
            >
              {clip.Time.toFixed(2)} {clip.Key || `T${clip.Track}`}
            </button>
          )
        })}
        {clips.length === 0 && (
          <span className="hint">暂无 Clip</span>
        )}
      </div>
    </div>
  )
}
