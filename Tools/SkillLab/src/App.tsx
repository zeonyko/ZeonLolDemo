import { useEffect, useMemo, useRef, useState } from 'react'
import { EventLog } from './components/EventLog'
import { NodeCanvas } from './components/NodeCanvas'
import { NodeInspector } from './components/NodeInspector'
import { Preview2D } from './components/Preview2D'
import { SkillLibrary } from './components/SkillLibrary'
import { Splitter } from './components/SplitPane'
import { TimelineEditor, type ClipRef } from './components/TimelineEditor'
import { loadSkillCatalog } from './data/catalog'
import { loadLibraryState, saveLibraryState } from './data/folders'
import {
  loadEditorLayout,
  loadNodePositions,
  saveEditorLayout,
  saveNodePositions,
  type EditorLayoutState,
  type NodePositions,
} from './lib/editorLayout'
import { SkillHistory } from './lib/history'
import { buildFlowGraph, type FlowNode } from './lib/pipeline'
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
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('target')
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [library, setLibrary] = useState(() => loadLibraryState(catalog))
  const [layout, setLayout] = useState<EditorLayoutState>(() =>
    loadEditorLayout(),
  )
  const [positions, setPositions] = useState<NodePositions>({})
  const [debugTab, setDebugTab] = useState<'preview' | 'events' | 'info'>(
    'preview',
  )
  const [sandboxUnits, setSandboxUnits] = useState<SandboxUnit[]>(() =>
    defaultSandboxUnits(),
  )
  const historyRef = useRef(new SkillHistory())
  const rafRef = useRef<number | null>(null)
  const lastTsRef = useRef<number | null>(null)
  const [, bumpHistory] = useState(0)

  const source = useMemo(
    () => catalog.find((s) => s.id === selectedId) ?? null,
    [selectedId],
  )

  useEffect(() => {
    saveLibraryState(library)
  }, [library])

  useEffect(() => {
    saveEditorLayout(layout)
  }, [layout])

  useEffect(() => {
    if (!source) {
      setDraft(null)
      return
    }
    historyRef.current.clear()
    const next = cloneSkill(source.file)
    setDraft(next)
    setPositions(loadNodePositions(source.id))
    setSelectedNodeId('target')
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    setSandboxUnits(defaultSandboxUnits())
    bumpHistory((n) => n + 1)
  }, [source])

  useEffect(() => {
    if (!source) return
    saveNodePositions(source.id, positions)
  }, [positions, source])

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

  const flow = useMemo(
    () => (draft ? buildFlowGraph(draft) : { nodes: [], edges: [] }),
    [draft],
  )
  const selectedNode =
    flow.nodes.find((n) => n.id === selectedNodeId) ?? null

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

  function commitDraft(mutator: (prev: SkillConfigFile) => SkillConfigFile) {
    setDraft((prev) => {
      if (!prev) return prev
      historyRef.current.push(prev)
      bumpHistory((n) => n + 1)
      return mutator(prev)
    })
  }

  function patchLogic(patch: Partial<SkillConfigFile['Logic']>) {
    commitDraft((prev) => ({
      ...prev,
      Logic: { ...prev.Logic, ...patch },
    }))
  }

  function patchClip(ref: ClipRef, patch: Partial<SkillClip>) {
    commitDraft((prev) => {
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

  function setDraftTracked(next: SkillConfigFile) {
    commitDraft(() => next)
  }

  function undo() {
    if (!draft) return
    const prev = historyRef.current.undo(draft)
    if (prev) {
      setDraft(prev)
      bumpHistory((n) => n + 1)
    }
  }

  function redo() {
    if (!draft) return
    const next = historyRef.current.redo(draft)
    if (next) {
      setDraft(next)
      bumpHistory((n) => n + 1)
    }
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
    historyRef.current.clear()
    const next = cloneSkill(source.file)
    setDraft(next)
    setSelectedNodeId('target')
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    setSandboxUnits(defaultSandboxUnits())
    bumpHistory((n) => n + 1)
  }

  function selectFlowNode(node: FlowNode | null) {
    setSelectedNodeId(node?.id ?? null)
    if (node?.clipRef) {
      setSelectedClip(node.clipRef)
      if (node.time != null) {
        setPlaying(false)
        setTime(node.time)
      }
    }
  }

  function selectClip(ref: ClipRef | null) {
    setSelectedClip(ref)
    if (!ref || !draft) {
      if (!ref) setSelectedNodeId(null)
      return
    }
    if (ref.side === 'presentation') {
      patchLayout({ showPresentation: true })
    }
    const match = flow.nodes.find(
      (n) =>
        n.clipRef?.side === ref.side && n.clipRef.index === ref.index,
    )
    if (match) {
      setSelectedNodeId(match.id)
    } else if (ref.side === 'presentation') {
      setSelectedNodeId(`presentation:${ref.index}`)
    } else {
      // 逻辑轨 Clip 未必对应独立效果节点，仍交给检查器显示 Clip 属性
      setSelectedNodeId(null)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing =
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (typing) return
        e.preventDefault()
        undo()
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' ||
          (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (typing) return
        e.preventDefault()
        redo()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        exportJson()
      }
      if (e.code === 'Space' && !typing) {
        // Space also used for canvas pan — only toggle play when not in canvas with space held for pan
        // handled separately; leave play to toolbar / explicit Space when not panning is complex
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function patchLayout(patch: Partial<EditorLayoutState>) {
    setLayout((prev) => ({ ...prev, ...patch }))
  }

  if (!draft || !playbackModel || !sandboxModel || !frame || !source) {
    return (
      <div className="ide">
        <header className="ide-toolbar">
          <strong>技能实验室</strong>
        </header>
        <div className="empty">Config/Skills 下没有可加载的技能</div>
      </div>
    )
  }

  const duration = skillDuration(draft)
  const libraryW = layout.libraryCollapsed ? 36 : layout.libraryWidth
  const inspectorW = layout.inspectorCollapsed ? 36 : layout.inspectorWidth
  const debugH = layout.debugCollapsed
    ? 32
    : layout.debugMaximized
      ? Math.max(320, layout.debugHeight + layout.timelineHeight)
      : layout.debugHeight
  const timelineH = layout.debugMaximized ? 0 : layout.timelineHeight

  return (
    <div className="ide">
      <header className="ide-toolbar">
        <div className="brand">
          <strong>技能实验室</strong>
          <span className="ide-skill-name">{draft.Logic.Name}</span>
          <span className="pill">{source.fileName}</span>
        </div>
        <div className="ide-toolbar-actions">
          <button
            type="button"
            disabled={!historyRef.current.canUndo()}
            onClick={undo}
          >
            撤销
          </button>
          <button
            type="button"
            disabled={!historyRef.current.canRedo()}
            onClick={redo}
          >
            重做
          </button>
          <button type="button" onClick={resetFromSource}>
            重置
          </button>
          <button type="button" className="primary" onClick={exportJson}>
            导出 / 保存
          </button>
          <label className="toolbar-check">
            <input
              type="checkbox"
              checked={layout.snapEnabled}
              onChange={(e) => patchLayout({ snapEnabled: e.target.checked })}
            />
            吸附
          </label>
          <select
            value={layout.snapStep}
            onChange={(e) =>
              patchLayout({ snapStep: Number(e.target.value) })
            }
            title="吸附精度"
          >
            <option value={0.01}>0.01s</option>
            <option value={0.05}>0.05s</option>
            <option value={0.1}>0.1s</option>
          </select>
          <button
            type="button"
            className="ghost"
            onClick={() =>
              patchLayout({ showPresentation: !layout.showPresentation })
            }
          >
            {layout.showPresentation ? '隐藏表现轨' : '显示表现轨'}
          </button>
        </div>
      </header>

      <div className="ide-body">
        <aside
          className={`ide-library${layout.libraryCollapsed ? ' collapsed' : ''}`}
          style={{ width: libraryW }}
        >
          {layout.libraryCollapsed ? (
            <button
              type="button"
              className="dock-expand"
              onClick={() => patchLayout({ libraryCollapsed: false })}
            >
              库
            </button>
          ) : (
            <>
              <div className="ide-side-head">
                <span>技能库</span>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => patchLayout({ libraryCollapsed: true })}
                >
                  收起
                </button>
              </div>
              <SkillLibrary
                items={catalog}
                selectedId={selectedId}
                library={library}
                onLibraryChange={setLibrary}
                onSelect={setSelectedId}
              />
            </>
          )}
        </aside>

        <Splitter
          axis="x"
          title="调整技能库宽度"
          onDrag={(dx) => {
            if (layout.libraryCollapsed) return
            patchLayout({
              libraryWidth: Math.min(360, Math.max(140, layout.libraryWidth + dx)),
            })
          }}
        />

        <div className="ide-center">
          {!layout.debugMaximized && (
            <div className="ide-canvas-wrap">
              <NodeCanvas
                file={draft}
                skillId={draft.Logic.SkillId}
                selectedId={selectedNodeId}
                positions={positions}
                onPositionsChange={setPositions}
                onSelect={selectFlowNode}
                onChange={setDraftTracked}
                playingTime={time}
                playing={playing}
              />
            </div>
          )}

          {!layout.debugMaximized && (
            <Splitter
              axis="y"
              title="调整画布 / 时间轴高度"
              onDrag={(dy) => {
                patchLayout({
                  timelineHeight: Math.min(
                    480,
                    Math.max(180, layout.timelineHeight - dy),
                  ),
                })
              }}
            />
          )}

          {!layout.debugMaximized && (
            <div className="ide-timeline" style={{ height: timelineH }}>
              <div className="ide-panel-head">
                <span>时间轴编辑器</span>
                <span className="pill">高度可调 · 多轨道分组</span>
              </div>
              <TimelineEditor
                file={draft}
                time={time}
                selected={selectedClip}
                showPresentation={layout.showPresentation}
                snapEnabled={layout.snapEnabled}
                snapStep={layout.snapStep}
                playing={playing}
                onTogglePlay={() => {
                  if (time >= duration) setTime(0)
                  setPlaying((p) => !p)
                }}
                onStop={() => {
                  setPlaying(false)
                  setTime(0)
                }}
                onSeek={(t) => {
                  setPlaying(false)
                  setTime(t)
                }}
                onSelect={selectClip}
                onMoveClip={(ref, nextTime) =>
                  patchClip(ref, { Time: nextTime })
                }
                onResizeClip={(ref, nextDuration) =>
                  patchClip(ref, { Duration: nextDuration })
                }
                focusClipKey={
                  selectedClip
                    ? `${selectedClip.side}:${selectedClip.index}`
                    : null
                }
              />
            </div>
          )}

          <Splitter
            axis="y"
            title="调整调试区高度"
            onDrag={(dy) => {
              if (layout.debugCollapsed) return
              patchLayout({
                debugHeight: Math.min(
                  420,
                  Math.max(100, layout.debugHeight - dy),
                ),
              })
            }}
          />

          <div
            className={`ide-debug${layout.debugCollapsed ? ' collapsed' : ''}`}
            style={{ height: debugH }}
          >
            <div className="ide-debug-head">
              <div className="ide-debug-tabs">
                <button
                  type="button"
                  className={debugTab === 'preview' ? 'active' : ''}
                  onClick={() => setDebugTab('preview')}
                >
                  场景预览
                </button>
                <button
                  type="button"
                  className={debugTab === 'events' ? 'active' : ''}
                  onClick={() => setDebugTab('events')}
                >
                  事件日志
                </button>
                <button
                  type="button"
                  className={debugTab === 'info' ? 'active' : ''}
                  onClick={() => setDebugTab('info')}
                >
                  调试信息
                </button>
              </div>
              <div className="ide-debug-actions">
                <span className="time-readout">{time.toFixed(3)}s</span>
                <button
                  type="button"
                  className="ghost"
                  onClick={() =>
                    patchLayout({
                      debugMaximized: !layout.debugMaximized,
                      debugCollapsed: false,
                    })
                  }
                  onDoubleClick={() =>
                    patchLayout({
                      debugMaximized: !layout.debugMaximized,
                      debugCollapsed: false,
                    })
                  }
                >
                  {layout.debugMaximized ? '还原' : '最大化'}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() =>
                    patchLayout({
                      debugCollapsed: !layout.debugCollapsed,
                      debugMaximized: false,
                    })
                  }
                >
                  {layout.debugCollapsed ? '展开' : '折叠'}
                </button>
              </div>
            </div>
            {!layout.debugCollapsed && (
              <div className="ide-debug-body">
                {debugTab === 'preview' && (
                  <Preview2D
                    model={sandboxModel}
                    frame={frame}
                    units={sandboxUnits}
                    onUnitsChange={setSandboxUnits}
                  />
                )}
                {debugTab === 'events' && (
                  <EventLog
                    model={playbackModel}
                    time={time}
                    events={reachedEvents}
                  />
                )}
                {debugTab === 'info' && (
                  <div className="debug-info">
                    <div>技能 ID · {draft.Logic.SkillId}</div>
                    <div>节点数 · {flow.nodes.length}</div>
                    <div>逻辑 Clip · {draft.Logic.Clips.length}</div>
                    <div>
                      选中节点 · {selectedNode?.id ?? '无'}
                    </div>
                    <div>
                      选中 Clip ·{' '}
                      {selectedClip
                        ? `${selectedClip.side}:${selectedClip.index}`
                        : '无'}
                    </div>
                    <div>视图坐标已与技能 JSON 分离（localStorage）</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <Splitter
          axis="x"
          title="调整检查器宽度"
          onDrag={(dx) => {
            if (layout.inspectorCollapsed) return
            patchLayout({
              inspectorWidth: Math.min(
                480,
                Math.max(240, layout.inspectorWidth - dx),
              ),
            })
          }}
        />

        <aside style={{ width: inspectorW }} className="ide-inspector">
          <NodeInspector
            file={draft}
            node={selectedNode}
            selectedClip={selectedClip}
            onPatchLogic={patchLogic}
            onPatchClip={patchClip}
            collapsed={layout.inspectorCollapsed}
            onToggleCollapse={() =>
              patchLayout({
                inspectorCollapsed: !layout.inspectorCollapsed,
              })
            }
          />
        </aside>
      </div>
    </div>
  )
}
