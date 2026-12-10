import { useEffect, useMemo, useState } from 'react'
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
  const [focusedFolderId, setFocusedFolderId] = useState<string | null>(null)
  const [hotkeysArmed, setHotkeysArmed] = useState(false)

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
    setFocusedFolderId(id)
    setEditingId(id)
    setDraftName(name)
  }

  function commitRename() {
    if (!editingId) return
    const name = draftName.trim()
    if (name) onLibraryChange(renameFolder(library, editingId, name))
    setEditingId(null)
  }

  function removeFolder(folderId: string) {
    const folder = library.folders.find((f) => f.id === folderId)
    if (!folder) return
    if (!window.confirm(`删除文件夹「${folder.name}」？技能会回到未分类。`)) {
      return
    }
    onLibraryChange(deleteFolder(library, folderId))
    if (focusedFolderId === folderId) setFocusedFolderId(null)
  }

  useEffect(() => {
    if (!hotkeysArmed) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing =
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      if (typing) return
      if (!focusedFolderId || focusedFolderId === '__uncategorized__') return

      const folder = library.folders.find((f) => f.id === focusedFolderId)
      if (!folder) return

      if (e.key === 'F2') {
        e.preventDefault()
        startRename(folder.id, folder.name)
        return
      }
      if (e.key === 'Delete') {
        e.preventDefault()
        removeFolder(folder.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const uncategorizedId = '__uncategorized__'
  const uncategorized = skillsInFolder(null)
  const uncategorizedCollapsed = !!collapsed[uncategorizedId]

  return (
    <div
      className="library-inner"
      onPointerEnter={() => setHotkeysArmed(true)}
      onPointerLeave={() => setHotkeysArmed(false)}
    >
      <div className="library-search-block">
        <input
          className="search"
          placeholder="搜索名称 / ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="library-search-actions">
          <button
            type="button"
            className="btn-add"
            onClick={() => {
              const name = window.prompt('新文件夹名称', '新分类')
              if (!name?.trim()) return
              onLibraryChange(createFolder(library, name.trim()))
            }}
          >
            + 文件夹
          </button>
          <span className="pill">{filtered.length}</span>
        </div>
      </div>
      <div className="library-scroll tree-root">
        {rootFolders.map((folder) => {
          const kids = skillsInFolder(folder.id)
          const isCollapsed = !!collapsed[folder.id]
          const focused = focusedFolderId === folder.id
          return (
            <div
              key={folder.id}
              className={`tree-folder${focused ? ' focused' : ''}`}
            >
              <div
                className="tree-folder-row"
                onClick={() => setFocusedFolderId(folder.id)}
              >
                <button
                  type="button"
                  className="tree-folder-toggle"
                  onClick={(e) => {
                    e.stopPropagation()
                    setFocusedFolderId(folder.id)
                    toggle(folder.id)
                  }}
                  onDoubleClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    startRename(folder.id, folder.name)
                  }}
                  title="双击或 F2 重命名"
                >
                  <span className="tree-caret" data-open={!isCollapsed} />
                  <span
                    className={`tree-folder-glyph${isCollapsed ? '' : ' open'}`}
                  />
                  {editingId === folder.id ? (
                    <input
                      className="tree-rename-input"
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
                    <span className="tree-folder-name">
                      {folder.name}
                      <span className="tree-count">{kids.length}</span>
                    </span>
                  )}
                </button>
                {editingId !== folder.id && (
                  <span className="row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title="重命名"
                      aria-label="重命名"
                      onClick={(e) => {
                        e.stopPropagation()
                        startRename(folder.id, folder.name)
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="删除文件夹"
                      aria-label="删除文件夹"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeFolder(folder.id)
                      }}
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>
              {!isCollapsed && (
                <div
                  className="tree-children"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const skillId = Number(
                      e.dataTransfer.getData('text/skill-id'),
                    )
                    if (!Number.isFinite(skillId)) return
                    onLibraryChange(
                      moveSkillToFolder(library, skillId, folder.id),
                    )
                  }}
                >
                  {kids.map((item, index) => (
                    <SkillRow
                      key={item.id}
                      item={item}
                      active={selectedId === item.id}
                      isLast={index === kids.length - 1}
                      onSelect={(id) => {
                        setFocusedFolderId(null)
                        onSelect(id)
                      }}
                    />
                  ))}
                  {kids.length === 0 && (
                    <div className="tree-empty">空</div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        <div className="tree-folder">
          <div className="tree-folder-row">
            <button
              type="button"
              className="tree-folder-toggle muted"
              onClick={() => {
                setFocusedFolderId(uncategorizedId)
                toggle(uncategorizedId)
              }}
            >
              <span className="tree-caret" data-open={!uncategorizedCollapsed} />
              <span
                className={`tree-folder-glyph muted${uncategorizedCollapsed ? '' : ' open'}`}
              />
              <span className="tree-folder-name">
                未分类
                <span className="tree-count">{uncategorized.length}</span>
              </span>
            </button>
          </div>
          {!uncategorizedCollapsed && (
            <div
              className="tree-children"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const skillId = Number(e.dataTransfer.getData('text/skill-id'))
                if (!Number.isFinite(skillId)) return
                onLibraryChange(moveSkillToFolder(library, skillId, null))
              }}
            >
              {uncategorized.map((item, index) => (
                <SkillRow
                  key={item.id}
                  item={item}
                  active={selectedId === item.id}
                  isLast={index === uncategorized.length - 1}
                  onSelect={(id) => {
                    setFocusedFolderId(null)
                    onSelect(id)
                  }}
                />
              ))}
              {uncategorized.length === 0 && (
                <div className="tree-empty">无未分类技能</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SkillRow({
  item,
  active,
  isLast,
  onSelect,
}: {
  item: SkillListItem
  active: boolean
  isLast: boolean
  onSelect: (id: number) => void
}) {
  return (
    <button
      type="button"
      className={`tree-file${active ? ' active' : ''}${isLast ? ' last' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/skill-id', String(item.id))
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={() => onSelect(item.id)}
      title={`${item.name}\n${item.id} · ${item.fileName}`}
    >
      <span className="tree-branch" aria-hidden />
      <span className="tree-file-glyph" aria-hidden />
      <span className="tree-file-name">{item.name}</span>
      <span className="tree-file-id">{item.id}</span>
    </button>
  )
}
