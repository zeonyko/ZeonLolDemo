import { useEffect, useMemo, useRef, useState } from 'react'
import { EventLog } from './components/EventLog'
import {
  Inspector,
  moduleTabFromNode,
  type ModuleTab,
} from './components/Inspector'
import { Preview2D } from './components/Preview2D'
import { SkillChain } from './components/SkillChain'
import { SkillLibrary } from './components/SkillLibrary'
import { TimelineEditor, type ClipRef } from './components/TimelineEditor'
import { loadSkillCatalog } from './data/catalog'
import { loadLibraryState, saveLibraryState } from './data/folders'
import type { ProjectileFile } from './data/projectiles'
import {
  activeSemanticNode,
  buildSemanticChain,
  type SemanticNode,
} from './lib/chain'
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
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [moduleTab, setModuleTab] = useState<ModuleTab>('target')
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
    setDraft(cloneSkill(source.file))
    setSelectedClip(null)
    setSelectedNodeId(null)
    setTime(0)
    setPlaying(false)
    setSandboxUnits(defaultSandboxUnits())
  }, [source])

  const semanticNodes = useMemo(
    () => (draft ? buildSemanticChain(draft) : []),
    [draft],
  )
  const activeNode = useMemo(
    () => activeSemanticNode(semanticNodes, time),
    [semanticNodes, time],
  )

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
    setDraft(cloneSkill(source.file))
    setSelectedClip(null)
    setSelectedNodeId(null)
    setTime(0)
    setPlaying(false)
    setSandboxUnits(defaultSandboxUnits())
  }

  function onSelectNode(node: SemanticNode) {
    setSelectedNodeId(node.id)
    setModuleTab(moduleTabFromNode(node))
    setPlaying(false)
    if (node.time != null) setTime(node.time)
    if (node.refs[0]) setSelectedClip(node.refs[0])
    else setSelectedClip(null)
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
          <span>时间轴 · {source.fileName}</span>
        </div>
        <div className="pill">{draft.Logic.Name}</div>
        <div className="topbar-actions">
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

      <div className="workspace">
        <SkillLibrary
          items={catalog}
          selectedId={selectedId}
          library={library}
          onLibraryChange={setLibrary}
          onSelect={setSelectedId}
        />

        <div className="panel timeline-panel">
          <div className="panel-title">
            <span>技能链路 · 时间轴</span>
            <span className="pill">
              {showPresentation ? 'Logic + Presentation' : 'Logic only'}
            </span>
          </div>

          <div className="pipeline-strip">
            <div className="pipeline-label">语义链路</div>
            <SkillChain
              nodes={semanticNodes}
              time={time}
              activeId={activeNode?.id ?? null}
              selectedId={selectedNodeId}
              onSelect={onSelectNode}
              layout="horizontal"
            />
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
            onSelect={(ref) => {
              setSelectedClip(ref)
              if (!ref) return
              const match = semanticNodes.find((n) =>
                n.refs.some(
                  (r) => r.side === ref.side && r.index === ref.index,
                ),
              )
              setSelectedNodeId(match?.id ?? null)
            }}
            onMoveClip={(ref, nextTime) => patchClip(ref, { Time: nextTime })}
            onResizeClip={(ref, nextDuration) =>
              patchClip(ref, { Duration: nextDuration })
            }
          />
        </div>

        <Inspector
          file={draft}
          selected={selectedClip}
          selectedNodeId={selectedNodeId}
          time={time}
          moduleTab={moduleTab}
          onModuleTab={setModuleTab}
          onPatchLogic={patchLogic}
          onPatchClip={patchClip}
          onSelectNode={onSelectNode}
          onClearSelection={() => {
            setSelectedClip(null)
            setSelectedNodeId(null)
          }}
          projectileDrafts={projectileDrafts}
          onProjectileDraft={(id, projFile) =>
            setProjectileDrafts((prev) => ({ ...prev, [id]: projFile }))
          }
        />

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
  )
}
