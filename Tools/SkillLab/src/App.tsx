import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipQuickJump } from './components/ClipQuickJump'
import { EventLog } from './components/EventLog'
import { Preview2D } from './components/Preview2D'
import { ProjectileEditor } from './components/ProjectileEditor'
import { ProjectileLibrary } from './components/ProjectileLibrary'
import { PropertyDock } from './components/PropertyDock'
import { SkillLibrary } from './components/SkillLibrary'
import { Splitter } from './components/SplitPane'
import { TimelineEditor, type ClipRef } from './components/TimelineEditor'
import { WinChromeButton } from './components/WinChrome'
import { loadSkillCatalog } from './data/catalog'
import { loadLibraryState, saveLibraryState } from './data/folders'
import {
  createBlankProjectile,
  duplicateProjectile,
  mergeProjectileLibrary,
  nextProjectileId,
  projectileCatalog,
  type ProjectileFile,
  type ProjectileListItem,
} from './data/projectiles'
import {
  loadEditorLayout,
  saveEditorLayout,
  type EditorLayoutState,
} from './lib/editorLayout'
import { SkillHistory } from './lib/history'
import { ProjectileHistory } from './lib/projectileHistory'
import { useIsMobile } from './lib/useIsMobile'
import {
  loadSandboxLayout,
  saveSandboxLayout,
} from './lib/sandboxLayout'
import { buildPlayback, eventsUpTo } from './sim/playback'
import { buildProjectileProbeSkill } from './sim/projectilePreview'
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

type Workspace = 'skill' | 'projectile'
type FireMode = 'direction' | 'lock'
type MobilePanel = 'library' | 'edit' | 'preview' | 'props'

function downloadJson(fileName: string, data: unknown) {
  const text = `${JSON.stringify(data, null, 4)}\n`
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export default function App() {
  const isMobile = useIsMobile()
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>('preview')
  const [workspace, setWorkspace] = useState<Workspace>('skill')
  const [selectedProjectileId, setSelectedProjectileId] = useState<
    number | null
  >(projectileCatalog[0]?.id ?? null)
  /** 改过/新建的子弹草稿；技能预览同样读它，改子弹即时反映到引用它的技能 */
  const [projectileDrafts, setProjectileDrafts] = useState<
    Record<number, ProjectileFile>
  >({})
  const [projectileExtras, setProjectileExtras] = useState<
    ProjectileListItem[]
  >([])
  /** 最近一次导出的 JSON，用于判断「未导出」 */
  const [projectileExported, setProjectileExported] = useState<
    Record<number, string>
  >({})
  const [fireMode, setFireMode] = useState<FireMode>('direction')
  const projectileHistoryRef = useRef(new ProjectileHistory())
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
    bumpHistory((n) => n + 1)
  }, [source])

  const projectileItems = useMemo(
    () => mergeProjectileLibrary(projectileExtras, projectileDrafts),
    [projectileExtras, projectileDrafts],
  )
  const currentProjectile = useMemo(
    () =>
      projectileItems.find((p) => p.id === selectedProjectileId)?.file ?? null,
    [projectileItems, selectedProjectileId],
  )
  const projectileDirtyIds = useMemo(() => {
    const ids = new Set<number>()
    for (const [key, file] of Object.entries(projectileDrafts)) {
      const id = Number(key)
      const base =
        projectileExported[id] ??
        (() => {
          const src = projectileCatalog.find((p) => p.id === id)
          return src ? JSON.stringify(src.file) : null
        })()
      if (JSON.stringify(file) !== base) ids.add(id)
    }
    return ids
  }, [projectileDrafts, projectileExported])

  const probeSkill = useMemo(
    () =>
      workspace === 'projectile' && currentProjectile
        ? buildProjectileProbeSkill(currentProjectile, fireMode)
        : null,
    [workspace, currentProjectile, fireMode],
  )
  /** 子弹工作区预览的是合成的「试射技能」，其余播放逻辑与技能完全共用 */
  const activeSkill = workspace === 'projectile' ? probeSkill : draft

  // 站位布局按技能 / 试射记忆，播放不会清空
  const layoutKey =
    workspace === 'projectile'
      ? (probeSkill?.Logic.SkillId ?? null)
      : (source?.id ?? null)
  const layoutAimHint =
    workspace === 'projectile'
      ? fireMode === 'direction'
      : source
        ? buildSandboxModel(source.file).needsAimDirection
        : false

  function applySavedLayout(key: number, needsAimDirection: boolean) {
    const saved = loadSandboxLayout(key)
    setSandboxUnits(saved.units)
    setSandboxFacing(saved.facing)
    setLockedTargetId(saved.lockedTargetId ?? 'e1')
    // 方向技默认关自动朝向，方便右键改方向；锁敌技默认开
    setSandboxAutoAim(saved.hasAutoAim ? saved.autoAim : !needsAimDirection)
  }

  useEffect(() => {
    if (layoutKey == null) return
    setTime(0)
    setPlaying(false)
    setAftermath(0)
    setAftermathActive(false)
    applySavedLayout(layoutKey, layoutAimHint)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey])

  useEffect(() => {
    if (layoutKey == null) return
    saveSandboxLayout(layoutKey, {
      units: sandboxUnits,
      facing: sandboxFacing,
      autoAim: sandboxAutoAim,
      hasAutoAim: true,
      lockedTargetId,
    })
  }, [layoutKey, sandboxUnits, sandboxFacing, sandboxAutoAim, lockedTargetId])

  const playbackModel = useMemo(
    () => (activeSkill ? buildPlayback(activeSkill) : null),
    [activeSkill],
  )
  const sandboxModel = useMemo(
    () =>
      activeSkill ? buildSandboxModel(activeSkill, projectileDrafts) : null,
    [activeSkill, projectileDrafts],
  )
  const frame = useMemo(() => {
    if (!sandboxModel || !activeSkill) return null
    // scrubber 用技能时间；余波只加在采样时刻上
    const simTime = Math.min(time, sandboxModel.duration) + aftermath
    const facingOverride = sandboxAutoAim ? null : sandboxFacing
    return sampleSandbox(
      sandboxModel,
      simTime,
      activeSkill.Logic.Damage ?? 0,
      sandboxUnits,
      facingOverride,
      lockedTargetId,
    )
  }, [
    sandboxModel,
    activeSkill,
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

  function setProjectileDraft(file: ProjectileFile) {
    setProjectileDrafts((prev) => ({
      ...prev,
      [file.Logic.ProjectileId]: file,
    }))
  }

  function commitProjectile(next: ProjectileFile) {
    if (!currentProjectile) return
    projectileHistoryRef.current.push(currentProjectile)
    setProjectileDraft(next)
    bumpHistory((n) => n + 1)
  }

  function selectProjectile(id: number) {
    if (id !== selectedProjectileId) projectileHistoryRef.current.clear()
    setSelectedProjectileId(id)
    bumpHistory((n) => n + 1)
  }

  function addProjectile(file: ProjectileFile) {
    const id = file.Logic.ProjectileId
    setProjectileExtras((prev) => [
      ...prev,
      {
        id,
        name: file.Logic.Name,
        fileName: `Projectile_${id}.json`,
        file,
        ephemeral: true,
      },
    ])
    setProjectileDraft(file)
    selectProjectile(id)
  }

  function createProjectile() {
    addProjectile(createBlankProjectile(nextProjectileId(projectileItems)))
  }

  function duplicateProjectileById(id: number) {
    const src = projectileItems.find((p) => p.id === id)
    if (!src) return
    addProjectile(
      duplicateProjectile(src.file, nextProjectileId(projectileItems, id + 1)),
    )
  }

  function openProjectileWorkspace(id: number) {
    // 从技能跳过来时，按该技能的瞄准方式试射
    if (sandboxModel) {
      setFireMode(sandboxModel.isSingleTarget ? 'lock' : 'direction')
    }
    selectProjectile(id)
    setWorkspace('projectile')
    setMobilePanel('edit')
  }

  function openSkillWorkspace(skillId?: number) {
    if (skillId != null) {
      setSelectedId(skillId)
      setMobilePanel('edit')
    }
    setWorkspace('skill')
    bumpHistory((n) => n + 1)
  }

  function changeFireMode(mode: FireMode) {
    setFireMode(mode)
    setPlaying(false)
    clearAftermath()
    setTime(0)
  }

  const activeHistory =
    workspace === 'projectile'
      ? projectileHistoryRef.current
      : historyRef.current

  function undo() {
    if (workspace === 'projectile') {
      if (!currentProjectile) return
      const prev = projectileHistoryRef.current.undo(currentProjectile)
      if (prev) {
        setProjectileDraft(prev)
        bumpHistory((n) => n + 1)
      }
      return
    }
    if (!draft) return
    const prev = historyRef.current.undo(draft)
    if (prev) {
      setDraft(prev)
      bumpHistory((n) => n + 1)
    }
  }

  function redo() {
    if (workspace === 'projectile') {
      if (!currentProjectile) return
      const next = projectileHistoryRef.current.redo(currentProjectile)
      if (next) {
        setProjectileDraft(next)
        bumpHistory((n) => n + 1)
      }
      return
    }
    if (!draft) return
    const next = historyRef.current.redo(draft)
    if (next) {
      setDraft(next)
      bumpHistory((n) => n + 1)
    }
  }

  function exportJson() {
    if (workspace === 'projectile') {
      if (!currentProjectile) return
      const id = currentProjectile.Logic.ProjectileId
      downloadJson(`Projectile_${id}.json`, currentProjectile)
      setProjectileDraft(currentProjectile)
      setProjectileExported((prev) => ({
        ...prev,
        [id]: JSON.stringify(currentProjectile),
      }))
      return
    }
    if (!draft) return
    downloadJson(`Skill_${draft.Logic.SkillId}.json`, draft)
  }

  function resetFromSource() {
    if (workspace === 'projectile') {
      if (selectedProjectileId == null) return
      const base = projectileCatalog.find((p) => p.id === selectedProjectileId)
      if (!base) return
      projectileHistoryRef.current.clear()
      setProjectileDrafts((prev) => {
        const next = { ...prev }
        delete next[selectedProjectileId]
        return next
      })
      setProjectileExported((prev) => {
        const next = { ...prev }
        delete next[selectedProjectileId]
        return next
      })
      bumpHistory((n) => n + 1)
      return
    }
    if (!source) return
    historyRef.current.clear()
    setDraft(cloneSkill(source.file))
    setSelectedClip(null)
    setTime(0)
    setPlaying(false)
    clearAftermath()
    applySavedLayout(source.id, buildSandboxModel(source.file).needsAimDirection)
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
  // 手机上一次只显示一个面板，折叠/最大化由底部导航决定，不改桌面端存档的布局
  const activeMobilePanel: MobilePanel =
    workspace === 'projectile' && mobilePanel === 'props' ? 'edit' : mobilePanel
  const view: EditorLayoutState = isMobile
    ? {
        ...layout,
        libraryCollapsed: false,
        inspectorCollapsed: false,
        debugCollapsed: false,
        debugMaximized: activeMobilePanel === 'preview',
      }
    : layout
  const mobileTabs: Array<{ id: MobilePanel; label: string }> = [
    { id: 'library', label: workspace === 'skill' ? '技能库' : '子弹库' },
    { id: 'edit', label: workspace === 'skill' ? '时间轴' : '子弹编辑' },
    { id: 'preview', label: '预览' },
    ...(workspace === 'skill'
      ? [{ id: 'props' as const, label: '属性' }]
      : []),
  ]
  const libraryW = view.libraryCollapsed ? 36 : layout.libraryWidth
  const inspectorW = view.inspectorCollapsed ? 36 : layout.inspectorWidth
  const debugStyle = view.debugCollapsed
    ? { height: 32, flex: '0 0 auto' as const }
    : view.debugMaximized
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
    <div
      className={`ide timeline-driven${isMobile ? ` ide-mobile mp-${activeMobilePanel}` : ''}`}
    >
      <header className="ide-toolbar">
        <div className="brand">
          <strong>技能实验室</strong>
          <div className="workspace-tabs" role="tablist">
            <button
              type="button"
              className={workspace === 'skill' ? 'active' : ''}
              onClick={() => openSkillWorkspace()}
            >
              技能
            </button>
            <button
              type="button"
              className={workspace === 'projectile' ? 'active' : ''}
              onClick={() => {
                setWorkspace('projectile')
                bumpHistory((n) => n + 1)
              }}
            >
              子弹
            </button>
          </div>
          {workspace === 'skill' ? (
            <>
              <span className="ide-skill-name">{draft.Logic.Name}</span>
              <span className="pill">{source.fileName}</span>
            </>
          ) : (
            currentProjectile && (
              <>
                <span className="ide-skill-name">
                  {currentProjectile.Logic.Name}
                </span>
                <span className="pill">
                  Projectile_{currentProjectile.Logic.ProjectileId}.json
                </span>
              </>
            )
          )}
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
            disabled={!activeHistory.canUndo()}
            onClick={undo}
          >
            撤销
          </button>
          <button
            type="button"
            disabled={!activeHistory.canRedo()}
            onClick={redo}
          >
            重做
          </button>
          <button
            type="button"
            disabled={
              workspace === 'projectile' &&
              !projectileCatalog.some((p) => p.id === selectedProjectileId)
            }
            title={
              workspace === 'projectile'
                ? '还原为 Config/Projectiles 里的原始数据'
                : undefined
            }
            onClick={resetFromSource}
          >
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
          className={`ide-library${view.libraryCollapsed ? ' collapsed' : ''}`}
          style={{ width: libraryW }}
        >
          {view.libraryCollapsed ? (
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
                <span>{workspace === 'skill' ? '技能库' : '子弹库'}</span>
                <WinChromeButton
                  kind="min"
                  title="折叠库"
                  onClick={() => patchLayout({ libraryCollapsed: true })}
                />
              </div>
              {workspace === 'skill' ? (
                <SkillLibrary
                  items={catalog}
                  selectedId={selectedId}
                  library={library}
                  onLibraryChange={setLibrary}
                  onSelect={(id) => {
                    setSelectedId(id)
                    if (isMobile) setMobilePanel('edit')
                  }}
                />
              ) : (
                <ProjectileLibrary
                  items={projectileItems}
                  selectedId={selectedProjectileId}
                  dirtyIds={projectileDirtyIds}
                  onSelect={(id) => {
                    selectProjectile(id)
                    if (isMobile) setMobilePanel('edit')
                  }}
                  onCreate={createProjectile}
                  onDuplicate={duplicateProjectileById}
                />
              )}
            </>
          )}
        </aside>

        <Splitter
          axis="x"
          title="调整技能库宽度"
          onDrag={(dx) => {
            if (view.libraryCollapsed) return
            patchLayout({
              libraryWidth: Math.min(360, Math.max(140, layout.libraryWidth + dx)),
            })
          }}
        />

        <div className="ide-center">
          {!view.debugMaximized && workspace === 'projectile' && (
            <div className="ide-timeline-main">
              {currentProjectile ? (
                <ProjectileEditor
                  file={currentProjectile}
                  dirty={projectileDirtyIds.has(
                    currentProjectile.Logic.ProjectileId,
                  )}
                  usedBy={catalog
                    .map((s) =>
                      s.id === selectedId ? { ...s, file: draft } : s,
                    )
                    .filter((s) =>
                      s.file.Logic.Clips.some((c) =>
                        (c.Hit?.ProjectileSpawns ?? []).some(
                          (p) =>
                            p.ProjectileId ===
                            currentProjectile.Logic.ProjectileId,
                        ),
                      ),
                    )}
                  fireMode={fireMode}
                  onFireModeChange={changeFireMode}
                  onChange={commitProjectile}
                  onOpenSkill={openSkillWorkspace}
                />
              ) : (
                <div className="empty-soft">在左侧子弹库选择或新建一颗子弹</div>
              )}
            </div>
          )}

          {!view.debugMaximized && workspace === 'skill' && (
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
          {!view.debugCollapsed && workspace === 'skill' && (
            <ClipQuickJump
              file={draft}
              time={time}
              selected={selectedClip}
              showPresentation={layout.showPresentation}
              compact={view.debugMaximized}
              onSeek={(t) => {
                setPlaying(false)
                clearAftermath()
                setTime(t)
              }}
              onSelect={setSelectedClip}
            />
          )}

          {!view.debugMaximized && (
            <Splitter
              axis="y"
              title="调整调试区高度"
              onDrag={(dy) => {
                if (view.debugCollapsed) return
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
            className={`ide-debug${view.debugCollapsed ? ' collapsed' : ''}${view.debugMaximized ? ' maximized' : ''}`}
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
                  title={view.debugCollapsed ? '展开' : '折叠'}
                  onClick={() =>
                    patchLayout({
                      debugCollapsed: !view.debugCollapsed,
                      debugMaximized: false,
                    })
                  }
                />
                <WinChromeButton
                  kind={view.debugMaximized ? 'restore' : 'max'}
                  title={view.debugMaximized ? '向下还原' : '最大化'}
                  onClick={() =>
                    patchLayout({
                      debugMaximized: !view.debugMaximized,
                      debugCollapsed: false,
                    })
                  }
                />
              </div>
            </div>
            {!view.debugCollapsed && (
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
                          {activeSkill?.Logic.IsAutoAttack ? ' · 普攻' : ''}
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

        {workspace === 'skill' && (
          <>
            <Splitter
              axis="x"
              title="调整检查器宽度"
              onDrag={(dx) => {
                if (view.inspectorCollapsed) return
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
                projectileItems={projectileItems}
                onOpenProjectile={openProjectileWorkspace}
                collapsed={view.inspectorCollapsed}
                onToggleCollapse={() =>
                  patchLayout({
                    inspectorCollapsed: !view.inspectorCollapsed,
                  })
                }
              />
            </aside>
          </>
        )}
      </div>

      {isMobile && (
        <nav className="mobile-nav">
          {mobileTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={activeMobilePanel === tab.id ? 'active' : ''}
              onClick={() => setMobilePanel(tab.id)}
            >
              {tab.label}
              {tab.id === 'props' && selectedClip ? (
                <span className="tab-dot" />
              ) : null}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
