import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipQuickJump } from './components/ClipQuickJump'
import { EventLog } from './components/EventLog'
import { Preview2D } from './components/Preview2D'
import { PropertyDock } from './components/PropertyDock'
import { SkillLibrary } from './components/SkillLibrary'
import { Splitter } from './components/SplitPane'
import { TimelineEditor, type ClipRef } from './components/TimelineEditor'
import { WinChromeButton } from './components/WinChrome'
import { loadSkillCatalog } from './data/catalog'
import { loadLibraryState, saveLibraryState } from './data/folders'
import {
  loadEditorLayout,
  saveEditorLayout,
  type EditorLayoutState,
} from './lib/editorLayout'
import { SkillHistory } from './lib/history'
import {
  loadSandboxLayout,
  saveSandboxLayout,
} from './lib/sandboxLayout'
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
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loopPlay, setLoopPlay] = useState(false)
  const [playSpeed, setPlaySpeed] = useState(1)
  const [library, setLibrary] = useState(() => loadLibraryState(catalog))
  const [layout, setLayout] = useState<EditorLayoutState>(() =>
    loadEditorLayout(),
  )
  const [debugTab, setDebugTab] = useState<'preview' | 'events' | 'info'>(
    'preview',
  )
  const [sandboxUnits, setSandboxUnits] = useState<SandboxUnit[]>(() =>
    defaultSandboxUnits(),
  )
  const [sandboxFacing, setSandboxFacing] = useState(0)
  const [sandboxAutoAim, setSandboxAutoAim] = useState(true)
  const [lockedTargetId, setLockedTargetId] = useState<string | null>('e1')
  /** 技能轴结束后的余波（秒）：不拉长 scrubber，只推进 Buff/弹道视觉 */
  const [aftermath, setAftermath] = useState(0)
  const [aftermathActive, setAftermathActive] = useState(false)
  const historyRef = useRef(new SkillHistory())
  const rafRef = useRef<number | null>(null)
  const aftermathRafRef = useRef<number | null>(null)
  const lastTsRef = useRef<number | null>(null)
  const lastAftermathTsRef = useRef<number | null>(null)
  const playSpeedRef = useRef(playSpeed)
  const [, bumpHistory] = useState(0)

  useEffect(() => {
    playSpeedRef.current = playSpeed
  }, [playSpeed])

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
    setDraft(cloneSkill(source.file))
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    setAftermath(0)
    setAftermathActive(false)
    // 站位布局按技能记忆，播放不会清空
    const saved = loadSandboxLayout(source.id)
    const modelHints = buildSandboxModel(source.file)
    setSandboxUnits(saved.units)
    setSandboxFacing(saved.facing)
    setLockedTargetId(saved.lockedTargetId ?? 'e1')
    // 方向技默认关自动朝向，方便右键改方向；锁敌技默认开
    setSandboxAutoAim(
      saved.hasAutoAim
        ? saved.autoAim
        : !modelHints.needsAimDirection,
    )
    bumpHistory((n) => n + 1)
  }, [source])

  useEffect(() => {
    if (!source) return
    saveSandboxLayout(source.id, {
      units: sandboxUnits,
      facing: sandboxFacing,
      autoAim: sandboxAutoAim,
      hasAutoAim: true,
      lockedTargetId,
    })
  }, [source, sandboxUnits, sandboxFacing, sandboxAutoAim, lockedTargetId])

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
    // scrubber 用技能时间；余波只加在采样时刻上
    const simTime = Math.min(time, sandboxModel.duration) + aftermath
    const facingOverride = sandboxAutoAim ? null : sandboxFacing
    return sampleSandbox(
      sandboxModel,
      simTime,
      draft.Logic.Damage ?? 0,
      sandboxUnits,
      facingOverride,
      lockedTargetId,
    )
  }, [
    sandboxModel,
    draft,
    time,
    aftermath,
    sandboxUnits,
    sandboxAutoAim,
    sandboxFacing,
    lockedTargetId,
  ])

  function clearAftermath() {
    setAftermath(0)
    setAftermathActive(false)
    lastAftermathTsRef.current = null
    if (aftermathRafRef.current != null) {
      cancelAnimationFrame(aftermathRafRef.current)
      aftermathRafRef.current = null
    }
  }

  function beginAftermath() {
    setAftermath(0)
    setAftermathActive(true)
    lastAftermathTsRef.current = null
  }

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
    clearAftermath()
    const tick = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts
      const dt = ((ts - lastTsRef.current) / 1000) * playSpeedRef.current
      lastTsRef.current = ts
      setTime((prev) => {
        const next = prev + dt
        if (next >= sandboxModel.duration) {
          if (loopPlay) return 0
          setPlaying(false)
          beginAftermath()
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
  }, [playing, sandboxModel, loopPlay])

  // 技能轴结束后：墙钟推进余波，Buff/弹道继续走，不改 scrubber
  useEffect(() => {
    if (!aftermathActive || playing || !sandboxModel) {
      if (aftermathRafRef.current != null) {
        cancelAnimationFrame(aftermathRafRef.current)
        aftermathRafRef.current = null
      }
      lastAftermathTsRef.current = null
      return
    }
    const tick = (ts: number) => {
      if (lastAftermathTsRef.current == null) lastAftermathTsRef.current = ts
      const dt =
        ((ts - lastAftermathTsRef.current) / 1000) * playSpeedRef.current
      lastAftermathTsRef.current = ts
      setAftermath((prev) => prev + dt)
      aftermathRafRef.current = requestAnimationFrame(tick)
    }
    aftermathRafRef.current = requestAnimationFrame(tick)
    return () => {
      if (aftermathRafRef.current != null) {
        cancelAnimationFrame(aftermathRafRef.current)
      }
    }
  }, [aftermathActive, playing, sandboxModel])

  // 余波上已无 Buff、无飞行弹 → 只停表，保留偏移（清零会回到技能终点，Buff 又冒出来）
  useEffect(() => {
    if (!aftermathActive || !frame) return
    const liveBolts = frame.projectiles.some((p) => !p.impacted)
    if (frame.buffs.length === 0 && !liveBolts && aftermath > 0.05) {
      setAftermathActive(false)
      lastAftermathTsRef.current = null
      if (aftermathRafRef.current != null) {
        cancelAnimationFrame(aftermathRafRef.current)
        aftermathRafRef.current = null
      }
    }
  }, [aftermathActive, frame, aftermath])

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

  function addClip(side: ClipRef['side'], clip: SkillClip) {
    let newIndex = 0
    commitDraft((prev) => {
      if (side === 'logic') {
        newIndex = prev.Logic.Clips.length
        return {
          ...prev,
          Logic: { ...prev.Logic, Clips: [...prev.Logic.Clips, clip] },
        }
      }
      const existing = [...(prev.Presentation?.Clips ?? [])]
      newIndex = existing.length
      existing.push(clip)
      return {
        ...prev,
        Presentation: {
          SkillId: prev.Presentation?.SkillId ?? prev.Logic.SkillId,
          Clips: existing,
          CastVfxModule: prev.Presentation?.CastVfxModule,
          HitImpactModule: prev.Presentation?.HitImpactModule,
          DefaultAnimKey: prev.Presentation?.DefaultAnimKey,
          SuppressCastBurst: prev.Presentation?.SuppressCastBurst,
        },
      }
    })
    setSelectedClip({ side, index: newIndex })
  }

  function deleteClip(ref: ClipRef) {
    commitDraft((prev) => {
      if (ref.side === 'logic') {
        return {
          ...prev,
          Logic: {
            ...prev.Logic,
            Clips: prev.Logic.Clips.filter((_, i) => i !== ref.index),
          },
        }
      }
      return {
        ...prev,
        Presentation: {
          ...prev.Presentation,
          SkillId: prev.Presentation?.SkillId ?? prev.Logic.SkillId,
          Clips: (prev.Presentation?.Clips ?? []).filter(
            (_, i) => i !== ref.index,
          ),
        },
      }
    })
    setSelectedClip(null)
  }

  function clearTrack(trackId: number) {
    commitDraft((prev) => {
      const metaSide =
        trackId <= 4 ? ('presentation' as const) : ('logic' as const)
      if (metaSide === 'logic') {
        return {
          ...prev,
          Logic: {
            ...prev.Logic,
            Clips: prev.Logic.Clips.filter((c) => c.Track !== trackId),
          },
        }
      }
      return {
        ...prev,
        Presentation: {
          ...prev.Presentation,
          SkillId: prev.Presentation?.SkillId ?? prev.Logic.SkillId,
          Clips: (prev.Presentation?.Clips ?? []).filter(
            (c) => c.Track !== trackId,
          ),
        },
      }
    })
    setSelectedClip(null)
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
    setDraft(cloneSkill(source.file))
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    const saved = loadSandboxLayout(source.id)
    const modelHints = buildSandboxModel(source.file)
    setSandboxUnits(saved.units)
    setSandboxFacing(saved.facing)
    setLockedTargetId(saved.lockedTargetId ?? 'e1')
    setSandboxAutoAim(
      saved.hasAutoAim ? saved.autoAim : !modelHints.needsAimDirection,
    )
    bumpHistory((n) => n + 1)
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
        e.preventDefault()
        setPlaying((p) => !p)
      }
      // Delete Clip 由 TimelineEditor 处理，避免重复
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

  // 含弹道尾段，可能长于纯时间轴
  const duration = sandboxModel?.duration ?? skillDuration(draft)
  const libraryW = layout.libraryCollapsed ? 36 : layout.libraryWidth
  const inspectorW = layout.inspectorCollapsed ? 36 : layout.inspectorWidth
  const debugStyle = layout.debugCollapsed
    ? { height: 32, flex: '0 0 auto' as const }
    : layout.debugMaximized
      ? { flex: '1 1 auto' as const, minHeight: 0, height: 'auto' as const }
      : { height: layout.debugHeight, flex: '0 0 auto' as const }

  const aimModeLabel =
    sandboxModel?.isSingleTarget
      ? '单体锁敌'
      : sandboxModel?.needsAimDirection
        ? sandboxModel.allowedTargets === 2
          ? '落点'
          : '方向'
        : '自身'
  const facingDeg = frame
    ? ((frame.facing * 180) / Math.PI + 360) % 360
    : 0

  return (
    <div className="ide timeline-driven">
      <header className="ide-toolbar">
        <div className="brand">
          <strong>技能实验室</strong>
          <span className="pill">Timeline 驱动</span>
          <span className="ide-skill-name">{draft.Logic.Name}</span>
          <span className="pill">{source.fileName}</span>
        </div>
        <div className="ide-transport" title="时间轴 / 场景预览共用">
          <button
            type="button"
            className="primary"
            onClick={() => {
              clearAftermath()
              if (time >= duration - 1e-4) setTime(0)
              setPlaying((p) => !p)
            }}
          >
            {playing ? '暂停' : '播放'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              clearAftermath()
              setTime(0)
            }}
          >
            停到开头
          </button>
          <button
            type="button"
            className={loopPlay ? 'primary' : undefined}
            title="循环播放"
            onClick={() => setLoopPlay((v) => !v)}
          >
            循环
          </button>
          <label className="play-speed" title="播放 / 余波共用倍速">
            <span>倍速</span>
            <select
              value={playSpeed}
              onChange={(e) => setPlaySpeed(Number(e.target.value))}
            >
              <option value={0.25}>0.25×</option>
              <option value={0.5}>0.5×</option>
              <option value={0.75}>0.75×</option>
              <option value={1}>1×</option>
              <option value={1.5}>1.5×</option>
              <option value={2}>2×</option>
              <option value={3}>3×</option>
            </select>
          </label>
          <span className="time-readout">
            {time.toFixed(3)}s / {duration.toFixed(2)}s
            {aftermathActive
              ? ` · 余波 +${aftermath.toFixed(2)}s`
              : aftermath > 0.05
                ? ' · 余波结束'
                : ''}
          </span>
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
            导出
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
                <WinChromeButton
                  kind="min"
                  title="折叠技能库"
                  onClick={() => patchLayout({ libraryCollapsed: true })}
                />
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
            <div className="ide-timeline-main">
              <div className="ide-panel-head">
                <span>技能时间轴 · 核心编辑区</span>
                <span className="pill">多轨道并行 · Clip 驱动</span>
              </div>
              <TimelineEditor
                file={draft}
                time={time}
                selected={selectedClip}
                showPresentation={layout.showPresentation}
                snapEnabled={layout.snapEnabled}
                snapStep={layout.snapStep}
                onSeek={(t) => {
                  setPlaying(false)
                  clearAftermath()
                  setTime(t)
                }}
                onSelect={setSelectedClip}
                onMoveClip={(ref, nextTime) =>
                  patchClip(ref, { Time: nextTime })
                }
                onResizeClip={(ref, nextDuration) =>
                  patchClip(ref, { Duration: nextDuration })
                }
                onAddClip={addClip}
                onDeleteClip={deleteClip}
                onClearTrack={clearTrack}
                focusClipKey={
                  selectedClip
                    ? `${selectedClip.side}:${selectedClip.index}`
                    : null
                }
              />
            </div>
          )}

          {/* 最大化预览时变成「精简时间轴」；平时夹在轨道与场景之间方便边看边跳 */}
          {!layout.debugCollapsed && (
            <ClipQuickJump
              file={draft}
              time={time}
              selected={selectedClip}
              showPresentation={layout.showPresentation}
              compact={layout.debugMaximized}
              onSeek={(t) => {
                setPlaying(false)
                clearAftermath()
                setTime(t)
              }}
              onSelect={setSelectedClip}
            />
          )}

          {!layout.debugMaximized && (
            <Splitter
              axis="y"
              title="调整调试区高度"
              onDrag={(dy) => {
                if (layout.debugCollapsed) return
                patchLayout({
                  debugHeight: Math.min(
                    640,
                    Math.max(120, layout.debugHeight - dy),
                  ),
                })
              }}
            />
          )}

          <div
            className={`ide-debug${layout.debugCollapsed ? ' collapsed' : ''}${layout.debugMaximized ? ' maximized' : ''}`}
            style={debugStyle}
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
              <div className="ide-debug-actions win-chrome-group">
                <span className="time-readout faint">
                  {time.toFixed(3)}s
                </span>
                <WinChromeButton
                  kind="min"
                  title={layout.debugCollapsed ? '展开' : '折叠'}
                  onClick={() =>
                    patchLayout({
                      debugCollapsed: !layout.debugCollapsed,
                      debugMaximized: false,
                    })
                  }
                />
                <WinChromeButton
                  kind={layout.debugMaximized ? 'restore' : 'max'}
                  title={layout.debugMaximized ? '向下还原' : '最大化'}
                  onClick={() =>
                    patchLayout({
                      debugMaximized: !layout.debugMaximized,
                      debugCollapsed: false,
                    })
                  }
                />
              </div>
            </div>
            {!layout.debugCollapsed && (
              <div className="ide-debug-body">
                {debugTab === 'preview' && (
                  <Preview2D
                    model={sandboxModel}
                    frame={frame}
                    units={sandboxUnits}
                    onUnitsChange={(next) => {
                      setSandboxUnits(next)
                      // 改站位时回到开场，避免“播着却看起来没动”
                      if (playing || time > 0.001 || aftermathActive) {
                        setPlaying(false)
                        clearAftermath()
                        setTime(0)
                      }
                    }}
                    facing={sandboxAutoAim ? frame.facing : sandboxFacing}
                    autoAim={sandboxAutoAim}
                    playing={playing}
                    aftermath={aftermathActive ? aftermath : 0}
                    lockedTargetId={lockedTargetId}
                    onFacingChange={setSandboxFacing}
                    onAutoAimChange={setSandboxAutoAim}
                    onLockTarget={setLockedTargetId}
                  />
                )}
                {debugTab === 'events' && (
                  <EventLog
                    model={playbackModel}
                    time={time}
                    events={reachedEvents}
                  />
                )}
                {debugTab === 'info' && frame && sandboxModel && (
                  <div className="debug-info">
                    <div className="debug-info-grid">
                      <div>
                        <span className="k">技能</span>
                        <span>
                          {sandboxModel.name} · {sandboxModel.skillId}
                        </span>
                      </div>
                      <div>
                        <span className="k">瞄准</span>
                        <span>
                          {aimModeLabel}
                          {draft.Logic.IsAutoAttack ? ' · 普攻' : ''}
                        </span>
                      </div>
                      <div>
                        <span className="k">时间</span>
                        <span>
                          {frame.time.toFixed(3)}s / {frame.duration.toFixed(2)}s
                          {frame.lastKey ? ` · ${frame.lastKey}` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="k">朝向</span>
                        <span>
                          {facingDeg.toFixed(0)}°
                          {sandboxAutoAim ? ' · 自动' : ' · 手动'}
                        </span>
                      </div>
                      <div>
                        <span className="k">锁定</span>
                        <span>
                          {sandboxModel.isSingleTarget
                            ? lockedTargetId ?? '未选'
                            : '—（非锁敌）'}
                        </span>
                      </div>
                      <div>
                        <span className="k">射程</span>
                        <span>{sandboxModel.castRange.toFixed(1)}</span>
                      </div>
                    </div>

                    <div className="debug-section">
                      <div className="debug-section-title">单位 HP</div>
                      <ul className="debug-list">
                        {frame.units.map((u) => (
                          <li key={u.id}>
                            <span className={`fac fac-${u.faction}`}>
                              {u.label}
                            </span>
                            <span>
                              {Math.round(u.hp)}/{u.maxHp}
                            </span>
                            <span className="muted">
                              ({u.x.toFixed(1)}, {u.y.toFixed(1)})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="debug-section">
                      <div className="debug-section-title">
                        弹道 {frame.projectiles.length}
                      </div>
                      {frame.projectiles.length === 0 ? (
                        <div className="muted">当前时刻无飞行子弹</div>
                      ) : (
                        <ul className="debug-list">
                          {frame.projectiles.map((p) => (
                            <li key={p.id}>
                              <span>{p.name}</span>
                              <span>
                                {(p.progress * 100).toFixed(0)}%
                                {p.impacted ? ' · 到达' : ''}
                              </span>
                              <span className="muted">
                                宽 {p.width.toFixed(2)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="debug-section">
                      <div className="debug-section-title">
                        Buff {frame.buffs.length}
                      </div>
                      {frame.buffs.length === 0 ? (
                        <div className="muted">当前无 Buff</div>
                      ) : (
                        <ul className="debug-list">
                          {frame.buffs.map((b) => {
                            const unit = frame.units.find(
                              (u) => u.id === b.unitId,
                            )
                            const remain = Math.max(0, b.until - frame.time)
                            return (
                              <li key={`${b.unitId}-${b.buffId}-${b.until}`}>
                                <span className="fac">
                                  {unit?.label ?? b.unitId}
                                </span>
                                <span>{b.name}</span>
                                <span className="mono">
                                  剩余 {remain.toFixed(2)}s
                                </span>
                                <span className="muted">
                                  → {b.until.toFixed(2)}s
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>

                    <div className="debug-section">
                      <div className="debug-section-title">
                        命中流水 {frame.hitLog.length}
                      </div>
                      {frame.hitLog.length === 0 ? (
                        <div className="muted">
                          尚无命中。方向技：把敌军摆在朝向射线内并播放。
                        </div>
                      ) : (
                        <ul className="debug-list">
                          {frame.hitLog.map((h, i) => (
                            <li key={`${h.at}-${h.unitId}-${i}`}>
                              <span className="mono">
                                {h.at.toFixed(2)}s
                              </span>
                              <span
                                className={
                                  h.kind === 'capped' ? 'warn' : 'dmg'
                                }
                              >
                                {h.kind === 'capped'
                                  ? `人数上限 · ${h.label}`
                                  : `${h.label} -${h.amount}`}
                              </span>
                              <span className="muted">{h.source}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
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
                Math.max(260, layout.inspectorWidth - dx),
              ),
            })
          }}
        />

        <aside style={{ width: inspectorW }} className="ide-inspector">
          <PropertyDock
            file={draft}
            selected={selectedClip}
            onPatchClip={patchClip}
            onPatchLogic={patchLogic}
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
