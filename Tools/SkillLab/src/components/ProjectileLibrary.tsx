import { useMemo, useState } from 'react'
import type { ProjectileListItem } from '../data/projectiles'

interface Props {
  items: ProjectileListItem[]
  selectedId: number | null
  dirtyIds: Set<number>
  onSelect: (id: number) => void
  onCreate: () => void
  onDuplicate: (id: number) => void
}

export function ProjectileLibrary({
  items,
  selectedId,
  dirtyIds,
  onSelect,
  onCreate,
  onDuplicate,
}: Props) {
  const [query, setQuery] = useState('')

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

  return (
    <div className="skill-library projectile-library">
      <div className="library-toolbar">
        <input
          className="library-search"
          placeholder="搜索子弹 ID / 名称"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="primary" onClick={onCreate}>
          新建
        </button>
      </div>
      <ul className="library-tree">
        <li className="library-folder open">
          <div className="library-folder-row">
            <span className="folder-label">Config/Projectiles</span>
            <span className="folder-count">{filtered.length}</span>
          </div>
          <ul className="library-skills">
            {filtered.map((item) => {
              const active = item.id === selectedId
              const dirty = dirtyIds.has(item.id)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`library-skill${active ? ' active' : ''}`}
                    onClick={() => onSelect(item.id)}
                    onDoubleClick={() => onDuplicate(item.id)}
                    title="双击复制"
                  >
                    <span className="skill-id">{item.id}</span>
                    <span className="skill-name">
                      {item.name}
                      {item.ephemeral ? ' · 新' : ''}
                      {dirty ? ' ·' : ''}
                    </span>
                    {dirty && <span className="dirty-dot" title="未导出" />}
                  </button>
                </li>
              )
            })}
            {filtered.length === 0 && (
              <li className="library-empty">没有匹配的子弹</li>
            )}
          </ul>
        </li>
      </ul>
    </div>
  )
}
