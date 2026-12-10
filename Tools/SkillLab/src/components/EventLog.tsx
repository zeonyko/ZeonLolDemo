import type { PlaybackModel, SimEvent } from '../sim/playback'

interface Props {
  model: PlaybackModel
  time: number
  events: SimEvent[]
}

const KIND_LABEL: Record<SimEvent['kind'], string> = {
  phase: 'Phase',
  hit: 'Hit',
  motion: 'Motion',
  window: 'Window',
  presentation: 'Vfx',
  complete: 'Done',
}

export function EventLog({ model, time, events }: Props) {
  return (
    <div className="subpanel">
      <div className="panel-title">
        <span>事件记录</span>
        <span className="pill">
          {events.filter((e) => e.time <= time + 1e-4).length}/{model.events.length}
        </span>
      </div>
      <div className="panel-body">
        <ul className="event-list">
          {model.events.map((ev) => {
            const reached = ev.time <= time + 1e-4
            const isCurrent =
              reached &&
              Math.abs(ev.time - time) < 0.04 &&
              ev.kind !== 'complete'
            return (
              <li
                key={ev.id}
                className={`event-row${reached ? '' : ' future'}${isCurrent ? ' current' : ''}`}
              >
                <span className="t">{ev.time.toFixed(2)}s</span>
                <span className="kind">{KIND_LABEL[ev.kind]}</span>
                <span className="label" title={ev.detail}>
                  {ev.label}
                  {ev.detail !== '—' ? ` · ${ev.detail}` : ''}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
