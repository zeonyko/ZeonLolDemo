import type { ProjectileFile } from '../data/projectiles'
import type { SkillConfigFile } from '../types/skill'
import { buildSandboxModel, type SandboxModel } from './sandbox'

/** 用一颗子弹合成最小技能，复用现有场景预览 */
export function buildProjectileProbeSkill(
  projectile: ProjectileFile,
  mode: 'direction' | 'lock',
): SkillConfigFile {
  const id = projectile.Logic.ProjectileId
  const maxDist = Math.max(projectile.Logic.MaxDistance || 8, 1)
  const speed = Math.max(projectile.Logic.Speed || 14, 1)
  const flight = maxDist / speed
  const hitAt = 0.12
  const endAt = hitAt + flight + 0.25

  return {
    Logic: {
      SkillId: 90000000 + (id % 100000),
      Name: `试射 · ${projectile.Logic.Name || id}`,
      Type: 0,
      AllowedTargets: mode === 'lock' ? 1 : 3,
      CastRange: Math.min(maxDist, 12),
      Cooldown: 0,
      CostMana: 0,
      CanCastInStun: false,
      OrientToTargetOnCast: true,
      Damage: 100,
      IsAutoAttack: mode === 'lock',
      Clips: [
        {
          Time: 0,
          Duration: hitAt,
          Track: 10,
          Key: 'Windup',
          Param: '',
        },
        {
          Time: hitAt,
          Duration: 0.05,
          Track: 10,
          Key: 'Hit',
          Param: '',
          Hit: {
            AttackType: projectile.Logic.HitFeedback?.AttackType || '',
            CasterFeedbackType:
              projectile.Logic.HitFeedback?.CasterFeedbackType || '',
            ProjectileSpawns: [
              {
                ProjectileId: id,
                Anchor: {
                  SelectorType: 0,
                  Relation: 2,
                  SearchRadius: 0,
                  MaxTargetCount: Math.max(projectile.Logic.MaxTargets || 1, 1),
                  PositionOffsetX: 0,
                  PositionOffsetY: 0,
                  PositionOffsetZ: 0,
                  RotationOffsetX: 0,
                  RotationOffsetY: 0,
                  RotationOffsetZ: 0,
                },
                AngleOffsetX: 0,
                AngleOffsetY: 0,
                AngleOffsetZ: 0,
              },
            ],
          },
        },
        {
          Time: hitAt,
          Duration: Math.max(flight, 0.2),
          Track: 10,
          Key: 'Recovery',
          Param: '',
        },
        {
          Time: endAt,
          Duration: 0.05,
          Track: 10,
          Key: 'End',
          Param: '',
        },
      ],
    },
    Presentation: {
      SkillId: 90000000 + (id % 100000),
      Clips: [],
    },
  }
}

export function buildProjectileSandboxModel(
  projectile: ProjectileFile,
  mode: 'direction' | 'lock',
  overrides?: Record<number, ProjectileFile>,
): SandboxModel {
  const probe = buildProjectileProbeSkill(projectile, mode)
  const model = buildSandboxModel(probe, {
    ...overrides,
    [projectile.Logic.ProjectileId]: projectile,
  })
  return model
}
