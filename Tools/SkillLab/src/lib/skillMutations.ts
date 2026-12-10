import type {
  SkillAreaPayload,
  SkillClip,
  SkillConfigFile,
  SkillHitPayload,
  SkillProjectilePayload,
  SkillShapeHitPayload,
  TargetSelectorData,
} from '../types/skill'

export function defaultAnchor(
  patch: Partial<TargetSelectorData> = {},
): TargetSelectorData {
  return {
    SelectorType: 0,
    Relation: 2,
    SearchRadius: 0,
    MaxTargetCount: 1,
    PositionOffsetX: 0,
    PositionOffsetY: 0,
    PositionOffsetZ: 0,
    RotationOffsetX: 0,
    RotationOffsetY: 0,
    RotationOffsetZ: 0,
    ...patch,
  }
}

export function defaultShapeHit(): SkillShapeHitPayload {
  return {
    Name: '新判定',
    Anchor: defaultAnchor(),
    Shape: {
      ShapeType: 0,
      SizeX: 2,
      SizeY: 1.5,
      SizeZ: 0,
      OffsetX: 0,
      OffsetY: 0,
      OffsetZ: 0.5,
    },
    Effect: {
      Damage: { BaseDamage: 0, Coefficient: 1, DamageType: 0 },
      TargetBuffs: [],
      KnockbackDistance: 0,
    },
  }
}

export function defaultAreaSpawn(): SkillAreaPayload {
  return {
    Name: '新区域',
    Anchor: defaultAnchor({ SelectorType: 2, Relation: 2 }),
    Duration: 3,
    TickInterval: 0.5,
    ReplaceSame: true,
    Shape: {
      ShapeType: 1,
      SizeX: 2,
      SizeY: 2,
      SizeZ: 0,
      OffsetX: 0,
      OffsetY: 0,
      OffsetZ: 0,
    },
    TickEffect: {
      Damage: { BaseDamage: 0, Coefficient: 1, DamageType: 0 },
      TargetBuffs: [],
      KnockbackDistance: 0,
    },
  }
}

export function defaultProjectileSpawn(
  projectileId = 0,
): SkillProjectilePayload {
  return {
    ProjectileId: projectileId,
    Anchor: defaultAnchor(),
    AngleOffsetX: 0,
    AngleOffsetY: 0,
    AngleOffsetZ: 0,
  }
}

export function ensureHitPayload(clip: SkillClip): SkillHitPayload {
  return {
    AttackType: clip.Hit?.AttackType ?? '',
    CasterFeedbackType: clip.Hit?.CasterFeedbackType ?? '',
    ShapeHits: [...(clip.Hit?.ShapeHits ?? [])],
    ProjectileSpawns: [...(clip.Hit?.ProjectileSpawns ?? [])],
    AreaSpawns: [...(clip.Hit?.AreaSpawns ?? [])],
    CasterBuffs: [...(clip.Hit?.CasterBuffs ?? [])],
    Heal: clip.Hit?.Heal ?? 0,
  }
}

/** 找到第一条 Hit clip；没有则在末尾新建 */
export function ensureHitClipIndex(file: SkillConfigFile): {
  clips: SkillClip[]
  index: number
} {
  const clips = [...(file.Logic.Clips ?? [])]
  const existing = clips.findIndex((c) => c.Key === 'Hit' || !!c.Hit)
  if (existing >= 0) return { clips, index: existing }

  const lastTime = clips.reduce((m, c) => Math.max(m, c.Time), 0)
  clips.push({
    Time: Number((lastTime + 0.1).toFixed(2)),
    Duration: 0.05,
    Track: 10,
    Key: 'Hit',
    Param: '',
    Hit: {
      AttackType: '',
      CasterFeedbackType: '',
      ShapeHits: [],
      ProjectileSpawns: [],
      AreaSpawns: [],
      CasterBuffs: [],
      Heal: 0,
    },
  })
  return { clips, index: clips.length - 1 }
}

export function updateHitClip(
  file: SkillConfigFile,
  clipIndex: number,
  mutator: (hit: SkillHitPayload) => SkillHitPayload,
): SkillClip[] {
  return file.Logic.Clips.map((clip, i) => {
    if (i !== clipIndex) return clip
    const hit = mutator(ensureHitPayload(clip))
    return { ...clip, Hit: hit }
  })
}

export function listShapeHits(file: SkillConfigFile): Array<{
  clipIndex: number
  shapeIndex: number
  time: number
  shape: SkillShapeHitPayload
}> {
  const out: Array<{
    clipIndex: number
    shapeIndex: number
    time: number
    shape: SkillShapeHitPayload
  }> = []
  file.Logic.Clips.forEach((clip, clipIndex) => {
    ;(clip.Hit?.ShapeHits ?? []).forEach((shape, shapeIndex) => {
      out.push({ clipIndex, shapeIndex, time: clip.Time, shape })
    })
  })
  return out
}

export function listProjectileSpawns(file: SkillConfigFile): Array<{
  clipIndex: number
  spawnIndex: number
  time: number
  spawn: SkillProjectilePayload
}> {
  const out: Array<{
    clipIndex: number
    spawnIndex: number
    time: number
    spawn: SkillProjectilePayload
  }> = []
  file.Logic.Clips.forEach((clip, clipIndex) => {
    ;(clip.Hit?.ProjectileSpawns ?? []).forEach((spawn, spawnIndex) => {
      out.push({ clipIndex, spawnIndex, time: clip.Time, spawn })
    })
  })
  return out
}

export function listAreaSpawns(file: SkillConfigFile): Array<{
  clipIndex: number
  areaIndex: number
  time: number
  area: SkillAreaPayload
}> {
  const out: Array<{
    clipIndex: number
    areaIndex: number
    time: number
    area: SkillAreaPayload
  }> = []
  file.Logic.Clips.forEach((clip, clipIndex) => {
    ;(clip.Hit?.AreaSpawns ?? []).forEach((area, areaIndex) => {
      out.push({ clipIndex, areaIndex, time: clip.Time, area })
    })
  })
  return out
}
