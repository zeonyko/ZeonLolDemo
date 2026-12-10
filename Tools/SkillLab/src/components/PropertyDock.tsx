import { useEffect, useState } from 'react'
import { ClipInspectorBody } from './ClipInspector'
import { SkillSettings } from './SkillSettings'
import { WinChromeButton } from './WinChrome'
import type { ProjectileListItem } from '../data/projectiles'
import type { ClipRef, SkillClip, SkillConfigFile } from '../types/skill'

export type PropertyTab = 'settings' | 'clip'

interface Props {
  file: SkillConfigFile
  selected: ClipRef | null
  onPatchClip: (ref: ClipRef, patch: Partial<SkillClip>) => void
  onPatchLogic: (patch: Partial<SkillConfigFile['Logic']>) => void
  projectileItems?: ProjectileListItem[]
  onOpenProjectile?: (projectileId: number) => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}

/** 右侧统一属性区：技能基础配置 ↔ Clip 属性，可自由切换 */
export function PropertyDock({
  file,
  selected,
  onPatchClip,
  onPatchLogic,
  projectileItems,
  onOpenProjectile,
  collapsed,
  onToggleCollapse,
}: Props) {
  const [tab, setTab] = useState<PropertyTab>('settings')

  // 选中 Clip 时自动切到 Clip 页；取消选中不强制改回，方便对照配置
  useEffect(() => {
    if (selected) setTab('clip')
  }, [selected])

  if (collapsed) {
    return (
      <div className="inspector-dock collapsed">
        <button type="button" className="dock-expand" onClick={onToggleCollapse}>
          属性
        </button>
      </div>
    )
  }

  return (
    <div className="inspector-dock">
      <div className="inspector-dock-head property-dock-head">
        <div className="property-tabs">
          <button
            type="button"
            className={tab === 'settings' ? 'active' : ''}
            onClick={() => setTab('settings')}
          >
            技能配置
          </button>
          <button
            type="button"
            className={tab === 'clip' ? 'active' : ''}
            onClick={() => setTab('clip')}
          >
            Clip 属性
            {selected ? <span className="tab-dot" /> : null}
          </button>
        </div>
        {onToggleCollapse && (
          <WinChromeButton
            kind="min"
            title="折叠属性面板"
            onClick={onToggleCollapse}
          />
        )}
      </div>

      <div className="inspector-dock-body">
        {tab === 'settings' ? (
          <SkillSettings file={file} onPatchLogic={onPatchLogic} />
        ) : (
          <ClipInspectorBody
            file={file}
            selected={selected}
            onPatchClip={onPatchClip}
            onPatchLogic={onPatchLogic}
            projectileItems={projectileItems}
            onOpenProjectile={onOpenProjectile}
          />
        )}
      </div>
    </div>
  )
}
