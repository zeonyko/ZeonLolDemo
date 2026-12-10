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
    <div className="library-inner">
      <div className="library-search-block">
        <input
          className="search"
          placeholder="搜索名称 / ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="library-search-actions">
          <button type="button" className="btn-add" onClick={onCreate}>
            + 新建
          </button>
          <button
            type="button"
            className="ghost"
            disabled={selectedId == null}
            title="复制选中的子弹"
            onClick={() => selectedId != null && onDuplicate(selectedId)}
          >
            复制
          </button>
          <span className="pill">{filtered.length}</span>
        </div>
      </div>
      <div className="library-scroll tree-root">
        {filtered.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`tree-file${item.id === selectedId ? ' active' : ''}${index === filtered.length - 1 ? ' last' : ''}`}
            onClick={() => onSelect(item.id)}
            title={`${item.name}\n${item.id} · ${item.fileName}`}
          >
            <span className="tree-branch" aria-hidden />
            <span className="tree-file-glyph" aria-hidden />
            <span className="tree-file-name">
              {item.name}
              {item.ephemeral ? ' · 新' : ''}
              {dirtyIds.has(item.id) && (
                <span className="dirty-dot" title="未导出" />
              )}
            </span>
            <span className="tree-file-id">{item.id}</span>
          </button>
        ))}
        {filtered.length === 0 && <div className="tree-empty">无匹配</div>}
      </div>
    </div>
  )
}
