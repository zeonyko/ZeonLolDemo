import { useEffect, useMemo, useRef, useState } from 'react'
import { EventLog } from './components/EventLog'
import { ModuleWorkbench } from './components/ModuleWorkbench'
import { PipelineCanvas } from './components/PipelineCanvas'
import { Preview2D } from './components/Preview2D'
import { SkillLibrary } from './components/SkillLibrary'
import { TimelineEditor, type ClipRef } from './components/TimelineEditor'
import { loadSkillCatalog } from './data/catalog'
import { loadLibraryState, saveLibraryState } from './data/folders'
import type { ProjectileFile } from './data/projectiles'
import {
  addModuleToSkill,
  buildPipelineModules,
  removeModuleFromSkill,
  semanticIdForModule,
  type PipelineModuleKind,
} from './lib/pipeline'
import { buildPlayback, eventsUpTo } from './sim/playback'
import {
  buildSandboxModel,
  defaultSandboxUnits,
  sampleSandbox,
  type SandboxUnit,
} from './sim/sandbox'
import {
  cloneSkill,
  skillDuration,
  type SkillClip,
  type SkillConfigFile,
} from './types/skill'
import './styles/app.css'

const catalog = loadSkillCatalog()

export default function App() {
  const [selectedId, setSelectedId] = useState<number>(
    catalog.find((s) => s.id === 11010201)?.id ?? catalog[0]?.id ?? 0,
  )
  const [draft, setDraft] = useState<SkillConfigFile | null>(null)
  const [selectedClip, setSelectedClip] = useState<ClipRef | null>(null)
  const [selectedModule, setSelectedModule] =
    useState<PipelineModuleKind>('target')
  const [timelineOpen, setTimelineOpen] = useState(false)
  const [projectileDrafts, setProjectileDrafts] = useState<
    Record<number, ProjectileFile>
  >({})
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [showPresentation, setShowPresentation] = useState(false)
  const [library, setLibrary] = useState(() => loadLibraryState(catalog))
  const [sandboxUnits, setSandboxUnits] = useState<SandboxUnit[]>(() =>
    defaultSandboxUnits(),
  )
  const rafRef = useRef<number | null>(null)
  const lastTsRef = useRef<number | null>(null)

  const source = useMemo(
    () => catalog.find((s) => s.id === selectedId) ?? null,
    [selectedId],
  )

  useEffect(() => {
    saveLibraryState(library)
  }, [library])

  useEffect(() => {
    if (!source) {
      setDraft(null)
      return
    }
    const next = cloneSkill(source.file)
    setDraft(next)
    const modules = buildPipelineModules(next)
    setSelectedModule(modules.includes('judgment') ? 'judgment' : 'target')
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    setSandboxUnits(defaultSandboxUnits())
  }, [source])

  const playbackModel = useMemo(
    () => (draft ? buildPlayback(draft) : null),
    [draft],
  )
  const sandboxModel = useMemo(
    () => (draft ? buildSandboxModel(draft) : null),
    [draft],
  )
  const frame = useMemo(() => {
    if (!sandboxModel || !draft) return null
    return sampleSandbox(
      sandboxModel,
      time,
      draft.Logic.Damage ?? 0,
      sandboxUnits,
    )
  }, [sandboxModel, draft, time, sandboxUnits])

  const reachedEvents = useMemo(
    () => (playbackModel ? eventsUpTo(playbackModel, time) : []),
    [playbackModel, time],
  )

  useEffect(() => {
    if (!playing || !sandboxModel) {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      lastTsRef.current = null
      return
    }
    const tick = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts
      const dt = (ts - lastTsRef.current) / 1000
      lastTsRef.current = ts
      setTime((prev) => {
        const next = prev + dt
        if (next >= sandboxModel.duration) {
          setPlaying(false)
          return sandboxModel.duration
        }
        return next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    }
  }, [playing, sandboxModel])

  function patchLogic(patch: Partial<SkillConfigFile['Logic']>) {
    setDraft((prev) => {
      if (!prev) return prev
      return { ...prev, Logic: { ...prev.Logic, ...patch } }
    })
  }

  function patchClip(ref: ClipRef, patch: Partial<SkillClip>) {
    setDraft((prev) => {
      if (!prev) return prev
      if (ref.side === 'logic') {
        const Clips = prev.Logic.Clips.map((c, i) =>
          i === ref.index ? { ...c, ...patch } : c,
        )
        return { ...prev, Logic: { ...prev.Logic, Clips } }
      }
      const Clips = (prev.Presentation?.Clips ?? []).map((c, i) =>
        i === ref.index ? { ...c, ...patch } : c,
      )
      return {
        ...prev,
        Presentation: { ...prev.Presentation, Clips },
      }
    })
  }

  function exportJson() {
    if (!draft) return
    const text = `${JSON.stringify(draft, null, 4)}\n`
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Skill_${draft.Logic.SkillId}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function resetFromSource() {
    if (!source) return
    const next = cloneSkill(source.file)
    setDraft(next)
    setSelectedModule('target')
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    setSandboxUnits(defaultSandboxUnits())
    setProjectileDrafts({})
  }

  function addModule(kind: PipelineModuleKind) {
    setDraft((prev) => {
      if (!prev) return prev
      return addModuleToSkill(prev, kind)
    })
    setSelectedModule(kind)
  }

  function removeModule(kind: PipelineModuleKind) {
    setDraft((prev) => {
      if (!prev) return prev
      return removeModuleFromSkill(prev, kind)
    })
    setSelectedModule((cur) => (cur === kind ? 'target' : cur))
  }

  if (!draft || !playbackModel || !sandboxModel || !frame || !source) {
    return (
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <strong>技能实验室</strong>
            <span>Skill Lab</span>
          </div>
        </header>
        <div className="empty">Config/Skills 下没有可加载的技能</div>
      </div>
    )
  }

  const duration = skillDuration(draft)

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <strong>技能实验室</strong>
          <span>流水线 · {source.fileName}</span>
        </div>
        <div className="pill">{draft.Logic.Name}</div>
        <div className="topbar-actions">
          <button
            type="button"
            className="ghost"
            onClick={() => setTimelineOpen((v) => !v)}
          >
            {timelineOpen ? '收起时间轴' : '展开时间轴'}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => setShowPresentation((v) => !v)}
          >
            {showPresentation ? '隐藏表现轨' : '显示表现轨'}
          </button>
          <button type="button" onClick={resetFromSource}>
            重置
          </button>
          <button type="button" className="primary" onClick={exportJson}>
            导出 JSON
          </button>
        </div>
      </header>

      <div className="workspace pipeline-layout">
        <SkillLibrary
          items={catalog}
          selectedId={selectedId}
          library={library}
          onLibraryChange={setLibrary}
          onSelect={setSelectedId}
        />

        <div className="main-column">
          <div className="panel pipeline-panel">
            <PipelineCanvas
              file={draft}
              selected={selectedModule}
              onSelect={setSelectedModule}
              onAdd={addModule}
              onRemove={removeModule}
            />
          </div>

          <div className="panel workbench-panel">
            <ModuleWorkbench
              kind={selectedModule}
              file={draft}
              onPatchLogic={patchLogic}
              onPatchClip={patchClip}
              projectileDrafts={projectileDrafts}
              onProjectileDraft={(id, projFile) =>
                setProjectileDrafts((prev) => ({ ...prev, [id]: projFile }))
              }
            />
          </div>

          {timelineOpen && (
            <div className="panel timeline-panel compact-timeline">
              <div className="panel-title">
                <span>时间轴（时刻微调）</span>
                <span className="pill">
                  当前模块 · {semanticIdForModule(selectedModule)}
                </span>
              </div>
              <div className="timeline-toolbar">
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    if (time >= duration) setTime(0)
                    setPlaying((p) => !p)
                  }}
                >
                  {playing ? '暂停' : '播放'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false)
                    setTime(0)
                  }}
                >
                  停到开头
                </button>
                <span className="time-readout">
                  {time.toFixed(2)}s / {duration.toFixed(2)}s
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.01}
                  value={time}
                  onChange={(e) => {
                    setPlaying(false)
                    setTime(Number(e.target.value))
                  }}
                  style={{ flex: 1 }}
                />
              </div>
              <TimelineEditor
                file={draft}
                time={time}
                selected={selectedClip}
                showPresentation={showPresentation}
                onSeek={(t) => {
                  setPlaying(false)
                  setTime(t)
                }}
                onSelect={setSelectedClip}
                onMoveClip={(ref, nextTime) =>
                  patchClip(ref, { Time: nextTime })
                }
                onResizeClip={(ref, nextDuration) =>
                  patchClip(ref, { Duration: nextDuration })
                }
              />
            </div>
          )}

          <div className="preview-panel">
            <Preview2D
              model={sandboxModel}
              frame={frame}
              units={sandboxUnits}
              onUnitsChange={setSandboxUnits}
            />
            <EventLog
              model={playbackModel}
              time={time}
              events={reachedEvents}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
