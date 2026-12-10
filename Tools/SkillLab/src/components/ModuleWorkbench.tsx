import type { ProjectileFile } from '../data/projectiles'
import type { PipelineModuleKind } from '../lib/pipeline'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'
import { CastRulesEditor } from './CastRulesEditor'
import { JudgmentEditor } from './JudgmentEditor'
import { ProjectileModule } from './ProjectileModule'
import { TargetEditor } from './TargetEditor'

interface Props {
  kind: PipelineModuleKind
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  projectileDrafts: Record<number, ProjectileFile>
  onProjectileDraft: (id: number, file: ProjectileFile) => void
}

const TITLES: Record<PipelineModuleKind, string> = {
  target: '配置 · 目标选择',
  cast: '配置 · 施放规则',
  motion: '配置 · 位移',
  judgment: '配置 · 判定',
  projectile: '配置 · 投射物',
  area: '配置 · 区域',
  window: '配置 · 窗口收招',
}

export function ModuleWorkbench({
  kind,
  file,
  onPatchLogic,
  onPatchClip,
  projectileDrafts,
  onProjectileDraft,
}: Props) {
  return (
    <div className="module-workbench">
      <div className="module-workbench-title">{TITLES[kind]}</div>
      <div className="module-workbench-body">
        {kind === 'target' && (
          <TargetEditor
            file={file}
            onPatchLogic={onPatchLogic}
            onPatchClip={onPatchClip}
          />
        )}
        {kind === 'cast' && (
          <CastRulesEditor file={file} onPatchLogic={onPatchLogic} />
        )}
        {kind === 'judgment' && (
          <JudgmentEditor file={file} onPatchLogic={onPatchLogic} />
        )}
        {kind === 'projectile' && (
          <ProjectileModule
            file={file}
            onPatchLogic={onPatchLogic}
            projectileDrafts={projectileDrafts}
            onProjectileDraft={onProjectileDraft}
          />
        )}
        {kind === 'motion' && (
          <MotionEditor file={file} onPatchClip={onPatchClip} />
        )}
        {kind === 'area' && <AreaEditor file={file} onPatchLogic={onPatchLogic} />}
        {kind === 'window' && (
          <WindowEditor file={file} onPatchClip={onPatchClip} />
        )}
      </div>
    </div>
  )
}

function MotionEditor({
  file,
  onPatchClip,
}: {
  file: SkillConfigFile
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}) {
  const motions = file.Logic.Clips
    .map((c, index) => ({ c, index }))
    .filter(
      ({ c }) => c.Track === 12 || c.Motion || c.Key.startsWith('Commit'),
    )

  if (!motions.length) {
    return (
      <section className="inspector-section">
        <div className="empty" style={{ padding: 0 }}>
          还没有位移 Clip。可从流水线重新「添加 · 位移」。
        </div>
      </section>
    )
  }

  return (
    <section className="inspector-section">
      <p className="hint">调整闪现/冲刺距离与时刻。更细的轨道编辑可用下方时间轴。</p>
      {motions.map(({ c, index }) => (
        <div className="module-card" key={index}>
          <div className="field-grid">
            <div className="field">
              <label>Key</label>
              <input
                value={c.Key}
                onChange={(e) =>
                  onPatchClip({ side: 'logic', index }, { Key: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label>Time</label>
              <input
                type="number"
                step="0.01"
                value={c.Time}
                onChange={(e) =>
                  onPatchClip(
                    { side: 'logic', index },
                    { Time: Number(e.target.value) },
                  )
                }
              />
            </div>
            <div className="field">
              <label>距离</label>
              <input
                type="number"
                step="0.1"
                value={c.Motion?.Distance ?? 0}
                onChange={(e) =>
                  onPatchClip(
                    { side: 'logic', index },
                    {
                      Motion: {
                        MotionType: c.Motion?.MotionType ?? 1,
                        Distance: Number(e.target.value),
                        TargetType: c.Motion?.TargetType ?? 1,
                        CollisionPolicy: c.Motion?.CollisionPolicy ?? 0,
                      },
                    },
                  )
                }
              />
            </div>
            <div className="field">
              <label>类型 (1闪现 2冲刺 3跳)</label>
              <input
                type="number"
                min={1}
                max={3}
                value={c.Motion?.MotionType ?? 1}
                onChange={(e) =>
                  onPatchClip(
                    { side: 'logic', index },
                    {
                      Motion: {
                        MotionType: Number(e.target.value),
                        Distance: c.Motion?.Distance ?? 0,
                        TargetType: c.Motion?.TargetType ?? 1,
                        CollisionPolicy: c.Motion?.CollisionPolicy ?? 0,
                      },
                    },
                  )
                }
              />
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}

function AreaEditor({
  file,
  onPatchLogic,
}: {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
}) {
  const areas: Array<{
    clipIndex: number
    areaIndex: number
    time: number
    name: string
    duration: number
    tick: number
  }> = []
  file.Logic.Clips.forEach((clip, clipIndex) => {
    ;(clip.Hit?.AreaSpawns ?? []).forEach((a, areaIndex) => {
      areas.push({
        clipIndex,
        areaIndex,
        time: clip.Time,
        name: a.Name || '区域',
        duration: a.Duration,
        tick: a.TickInterval,
      })
    })
  })

  if (!areas.length) {
    return (
      <section className="inspector-section">
        <div className="empty" style={{ padding: 0 }}>
          还没有区域。从流水线添加「区域」。
        </div>
      </section>
    )
  }

  return (
    <section className="inspector-section">
      {areas.map((row) => (
        <div className="module-card" key={`${row.clipIndex}-${row.areaIndex}`}>
          <strong>
            {row.name} · @{row.time.toFixed(2)}s
          </strong>
          <div className="field-grid" style={{ marginTop: 8 }}>
            <div className="field">
              <label>持续</label>
              <input
                type="number"
                step="0.1"
                value={row.duration}
                onChange={(e) => {
                  const clips = file.Logic.Clips.map((c, i) => {
                    if (i !== row.clipIndex || !c.Hit) return c
                    const AreaSpawns = [...(c.Hit.AreaSpawns ?? [])]
                    AreaSpawns[row.areaIndex] = {
                      ...AreaSpawns[row.areaIndex],
                      Duration: Number(e.target.value),
                    }
                    return { ...c, Hit: { ...c.Hit, AreaSpawns } }
                  })
                  onPatchLogic({ Clips: clips })
                }}
              />
            </div>
            <div className="field">
              <label>Tick</label>
              <input
                type="number"
                step="0.1"
                value={row.tick}
                onChange={(e) => {
                  const clips = file.Logic.Clips.map((c, i) => {
                    if (i !== row.clipIndex || !c.Hit) return c
                    const AreaSpawns = [...(c.Hit.AreaSpawns ?? [])]
                    AreaSpawns[row.areaIndex] = {
                      ...AreaSpawns[row.areaIndex],
                      TickInterval: Number(e.target.value),
                    }
                    return { ...c, Hit: { ...c.Hit, AreaSpawns } }
                  })
                  onPatchLogic({ Clips: clips })
                }}
              />
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}

function WindowEditor({
  file,
  onPatchClip,
}: {
  file: SkillConfigFile
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
}) {
  const windows = file.Logic.Clips
    .map((c, index) => ({ c, index }))
    .filter(
      ({ c }) =>
        c.Track === 13 ||
        c.Track === 14 ||
        c.Key === 'AllowCancel' ||
        c.Key === 'AcceptInput' ||
        c.Key === 'Recovery' ||
        c.Key === 'End',
    )

  return (
    <section className="inspector-section">
      <p className="hint">取消窗、接招窗与收招阶段。</p>
      {windows.map(({ c, index }) => (
        <div className="module-card" key={index}>
          <div className="field-grid">
            <div className="field">
              <label>Key</label>
              <input
                value={c.Key}
                onChange={(e) =>
                  onPatchClip({ side: 'logic', index }, { Key: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label>Time</label>
              <input
                type="number"
                step="0.01"
                value={c.Time}
                onChange={(e) =>
                  onPatchClip(
                    { side: 'logic', index },
                    { Time: Number(e.target.value) },
                  )
                }
              />
            </div>
            <div className="field">
              <label>Duration</label>
              <input
                type="number"
                step="0.01"
                value={c.Duration}
                onChange={(e) =>
                  onPatchClip(
                    { side: 'logic', index },
                    { Duration: Number(e.target.value) },
                  )
                }
              />
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}
