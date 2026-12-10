import { useMemo, useState } from 'react'
import type { SkillListItem } from '../data/catalog'
import {
  createFolder,
  deleteFolder,
  moveSkillToFolder,
  renameFolder,
  type LabLibraryState,
} from '../data/folders'

interface Props {
  items: SkillListItem[]
  selectedId: number | null
  library: LabLibraryState
  onLibraryChange: (next: LabLibraryState) => void
  onSelect: (id: number) => void
}

export function SkillLibrary({
  items,
  selectedId,
  library,
  onLibraryChange,
  onSelect,
}: Props) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        String(item.id).includes(q) ||
        item.fileName.toLowerCase().includes(q),
    )
  }, [items, query])

  const rootFolders = library.folders.filter((f) => f.parentId == null)

  function skillsInFolder(folderId: string | null): SkillListItem[] {
    return filtered.filter((item) => {
      const placed = library.placement[String(item.id)]
      if (folderId == null) return !placed
      return placed === folderId
    })
  }

  function toggle(id: string) {
    setCollapsed((c) => ({ ...c, [id]: !c[id] }))
  }

  function startRename(id: string, name: string) {
    setEditingId(id)
    setDraftName(name)
  }

  function commitRename() {
    if (!editingId) return
    const name = draftName.trim()
    if (name) onLibraryChange(renameFolder(library, editingId, name))
    setEditingId(null)
  }

  return (
    <aside className="panel library">
      <div className="panel-title">
        <span>技能库</span>
        <span className="pill">{filtered.length}</span>
      </div>
      <div style={{ padding: 10, display: 'grid', gap: 8 }}>
        <input
          className="search"
          placeholder="搜索名称 / ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          onClick={() => {
            const name = window.prompt('新文件夹名称', '新分类')
            if (!name?.trim()) return
            onLibraryChange(createFolder(library, name.trim()))
          }}
        >
          新建文件夹
        </button>
        <div className="hint">仅展示分类，不写入技能 JSON</div>
      </div>
      <div className="panel-body">
        {rootFolders.map((folder) => {
          const kids = skillsInFolder(folder.id)
          const isCollapsed = collapsed[folder.id]
          return (
            <div key={folder.id} className="folder-block">
              <div className="folder-row">
                <button
                  type="button"
                  className="folder-toggle"
                  onClick={() => toggle(folder.id)}
                >
                  {isCollapsed ? '▸' : '▾'}{' '}
                  {editingId === folder.id ? (
                    <input
                      value={draftName}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename()
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                    />
                  ) : (
                    <span>
                      {folder.name} · {kids.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="ghost icon-btn"
                  title="重命名"
                  onClick={() => startRename(folder.id, folder.name)}
                >
                  改
                </button>
                <button
                  type="button"
                  className="ghost icon-btn"
                  title="删除文件夹"
                  onClick={() => {
                    if (!window.confirm(`删除文件夹「${folder.name}」？技能只会回到未分类。`))
                      return
                    onLibraryChange(deleteFolder(library, folder.id))
                  }}
                >
                  删
                </button>
              </div>
              {!isCollapsed && (
                <div
                  className="folder-drop"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const skillId = Number(e.dataTransfer.getData('text/skill-id'))
                    if (!Number.isFinite(skillId)) return
                    onLibraryChange(moveSkillToFolder(library, skillId, folder.id))
                  }}
                >
                  {kids.map((item) => (
                    <SkillRow
                      key={item.id}
                      item={item}
                      active={selectedId === item.id}
                      onSelect={onSelect}
                    />
                  ))}
                  {kids.length === 0 && (
                    <div className="folder-empty">拖技能到这里</div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        <div className="folder-block">
          <div className="group-label">未分类 · {skillsInFolder(null).length}</div>
          <div
            className="folder-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const skillId = Number(e.dataTransfer.getData('text/skill-id'))
              if (!Number.isFinite(skillId)) return
              onLibraryChange(moveSkillToFolder(library, skillId, null))
            }}
          >
            {skillsInFolder(null).map((item) => (
              <SkillRow
                key={item.id}
                item={item}
                active={selectedId === item.id}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      </div>
    </aside>
  )
}

function SkillRow({
  item,
  active,
  onSelect,
}: {
  item: SkillListItem
  active: boolean
  onSelect: (id: number) => void
}) {
  return (
    <button
      type="button"
      className={`skill-item${active ? ' active' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/skill-id', String(item.id))
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => onSelect(item.id)}
    >
      <span className="name">{item.name}</span>
      <span className="meta">{item.id}</span>
    </button>
  )
}
