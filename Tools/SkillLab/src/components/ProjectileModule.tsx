import { useMemo, useState } from 'react'
import {
  findProjectile,
  projectileCatalog,
  type ProjectileFile,
  type ProjectileLogic,
} from '../data/projectiles'
import {
  defaultAnchor,
  ensureHitClipIndex,
  listProjectileSpawns,
  updateHitClip,
} from '../lib/skillMutations'
import type { SkillConfigFile } from '../types/skill'

interface Props {
  file: SkillConfigFile
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  /** 弹道表草稿：改的是 Projectile_*.json 语义，导出时单独下载 */
  projectileDrafts: Record<number, ProjectileFile>
  onProjectileDraft: (id: number, file: ProjectileFile) => void
}

export function ProjectileModule({
  file,
  onPatchLogic,
  projectileDrafts,
  onProjectileDraft,
}: Props) {
  const spawns = listProjectileSpawns(file)
  const [focusId, setFocusId] = useState<number | null>(
    spawns[0]?.spawn.ProjectileId ?? projectileCatalog[0]?.id ?? null,
  )

  const active = useMemo(() => {
    if (focusId == null) return null
    if (projectileDrafts[focusId]) return projectileDrafts[focusId]
    return findProjectile(focusId)?.file ?? null
  }, [focusId, projectileDrafts])

  function addSpawn() {
    const firstId = projectileCatalog[0]?.id
    if (firstId == null) return
    const { clips, index } = ensureHitClipIndex(file)
    const next = clips.map((c, i) => {
      if (i !== index) return c
      const hit = {
        AttackType: c.Hit?.AttackType ?? '',
        CasterFeedbackType: c.Hit?.CasterFeedbackType ?? '',
        ShapeHits: [...(c.Hit?.ShapeHits ?? [])],
        ProjectileSpawns: [
          ...(c.Hit?.ProjectileSpawns ?? []),
          {
            ProjectileId: firstId,
            Anchor: defaultAnchor({ SelectorType: 0, Relation: 2 }),
            AngleOffsetX: 0,
            AngleOffsetY: 0,
            AngleOffsetZ: 0,
          },
        ],
        AreaSpawns: [...(c.Hit?.AreaSpawns ?? [])],
        CasterBuffs: [...(c.Hit?.CasterBuffs ?? [])],
        Heal: c.Hit?.Heal ?? 0,
      }
      return { ...c, Key: c.Key || 'Hit', Track: 10, Hit: hit }
    })
    onPatchLogic({ Clips: next })
    setFocusId(firstId)
  }

  function removeSpawn(clipIndex: number, spawnIndex: number) {
    onPatchLogic({
      Clips: updateHitClip(file, clipIndex, (hit) => ({
        ...hit,
        ProjectileSpawns: (hit.ProjectileSpawns ?? []).filter(
          (_, i) => i !== spawnIndex,
        ),
      })),
    })
  }

  function patchLogicFields(patch: Partial<ProjectileLogic>) {
    if (focusId == null || !active) return
    const base = structuredClone(active)
    base.Logic = { ...base.Logic, ...patch }
    onProjectileDraft(focusId, base)
  }

  function exportProjectile() {
    if (focusId == null || !active) return
    const text = `${JSON.stringify(active, null, 4)}\n`
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Projectile_${focusId}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="inspector-section">
      <div className="row-between">
        <h3>投射物</h3>
        <button type="button" className="primary" onClick={addSpawn}>
          添加发射
        </button>
      </div>
      <p className="hint">
        上半：本技能在哪个 Hit 时刻发射哪条弹道。下半：该弹道表（Config/Projectiles）的飞行参数，可单独导出。
      </p>

      <h3>技能内发射点</h3>
      {spawns.length === 0 ? (
        <div className="empty" style={{ padding: 0 }}>
          当前技能没有 ProjectileSpawns。近战纯形状技可以没有投射物。
        </div>
      ) : (
        spawns.map((row) => (
          <div
            className="module-card"
            key={`${row.clipIndex}-${row.spawnIndex}`}
          >
            <div className="row-between">
              <strong>@{row.time.toFixed(2)}s 发射</strong>
              <button
                type="button"
                className="ghost"
                onClick={() => removeSpawn(row.clipIndex, row.spawnIndex)}
              >
                移除
              </button>
            </div>
            <div className="field-grid">
              <div className="field full">
                <label>弹道 ID</label>
                <select
                  value={row.spawn.ProjectileId}
                  onChange={(e) => {
                    const id = Number(e.target.value)
                    onPatchLogic({
                      Clips: updateHitClip(file, row.clipIndex, (hit) => {
                        const list = [...(hit.ProjectileSpawns ?? [])]
                        list[row.spawnIndex] = {
                          ...list[row.spawnIndex],
                          ProjectileId: id,
                        }
                        return { ...hit, ProjectileSpawns: list }
                      }),
                    })
                    setFocusId(id)
                  }}
                  onFocus={() => setFocusId(row.spawn.ProjectileId)}
                >
                  {projectileCatalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>角度偏移 Y</label>
                <input
                  type="number"
                  step="1"
                  value={row.spawn.AngleOffsetY ?? 0}
                  onChange={(e) =>
                    onPatchLogic({
                      Clips: updateHitClip(file, row.clipIndex, (hit) => {
                        const list = [...(hit.ProjectileSpawns ?? [])]
                        list[row.spawnIndex] = {
                          ...list[row.spawnIndex],
                          AngleOffsetY: Number(e.target.value),
                        }
                        return { ...hit, ProjectileSpawns: list }
                      }),
                    })
                  }
                />
              </div>
            </div>
            <button
              type="button"
              className="ghost"
              onClick={() => setFocusId(row.spawn.ProjectileId)}
            >
              编辑该弹道参数 →
            </button>
          </div>
        ))
      )}

      <h3>弹道表参数</h3>
      <div className="field-grid">
        <div className="field full">
          <label>选择要编辑的弹道</label>
          <select
            value={focusId ?? ''}
            onChange={(e) => setFocusId(Number(e.target.value))}
          >
            {projectileCatalog.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.id})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!active ? (
        <div className="empty" style={{ padding: 0 }}>
          没有可编辑的弹道配置。
        </div>
      ) : (
        <div className="module-card">
          <div className="row-between">
            <strong>
              {active.Logic.Name} · {active.Logic.ProjectileId}
              {projectileDrafts[active.Logic.ProjectileId] ? '（已改）' : ''}
            </strong>
            <button type="button" className="primary" onClick={exportProjectile}>
              导出弹道 JSON
            </button>
          </div>
          <div className="field-grid">
            <div className="field full">
              <label>名称</label>
              <input
                value={active.Logic.Name}
                onChange={(e) => patchLogicFields({ Name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>速度</label>
              <input
                type="number"
                step="0.5"
                value={active.Logic.Speed}
                onChange={(e) =>
                  patchLogicFields({ Speed: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>宽度</label>
              <input
                type="number"
                step="0.1"
                value={active.Logic.Width}
                onChange={(e) =>
                  patchLogicFields({ Width: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>最大距离</label>
              <input
                type="number"
                step="0.5"
                value={active.Logic.MaxDistance}
                onChange={(e) =>
                  patchLogicFields({ MaxDistance: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>最大命中数</label>
              <input
                type="number"
                min={1}
                value={active.Logic.MaxTargets}
                onChange={(e) =>
                  patchLogicFields({
                    MaxTargets: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
            <div className="field">
              <label>穿透数</label>
              <input
                type="number"
                min={0}
                value={active.Logic.PierceCount}
                onChange={(e) =>
                  patchLogicFields({ PierceCount: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>弹数</label>
              <input
                type="number"
                min={1}
                value={active.Logic.BoltCount}
                onChange={(e) =>
                  patchLogicFields({
                    BoltCount: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
            <div className="field">
              <label>散射角</label>
              <input
                type="number"
                step="1"
                value={active.Logic.SpreadDegrees}
                onChange={(e) =>
                  patchLogicFields({ SpreadDegrees: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>命中伤害系数</label>
              <input
                type="number"
                step="0.05"
                value={active.Logic.HitEffect?.Damage?.Coefficient ?? 1}
                onChange={(e) =>
                  patchLogicFields({
                    HitEffect: {
                      ...active.Logic.HitEffect,
                      Damage: {
                        BaseDamage:
                          active.Logic.HitEffect?.Damage?.BaseDamage ?? 0,
                        Coefficient: Number(e.target.value),
                        DamageType:
                          active.Logic.HitEffect?.Damage?.DamageType ?? 0,
                      },
                    },
                  })
                }
              />
            </div>
          </div>
          <p className="hint">
            弹道参数不在 Skill_*.json 里。改完请「导出弹道 JSON」放到 Config/Projectiles/。
          </p>
        </div>
      )}
    </section>
  )
}
