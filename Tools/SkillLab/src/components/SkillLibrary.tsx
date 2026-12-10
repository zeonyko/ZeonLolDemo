import { useMemo, useState } from 'react'
import { groupSkills, type SkillListItem } from '../data/catalog'

interface Props {
  items: SkillListItem[]
  selectedId: number | null
  onSelect: (id: number) => void
}

export function SkillLibrary({ items, selectedId, onSelect }: Props) {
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

  const groups = useMemo(() => groupSkills(filtered), [filtered])

  return (
    <aside className="panel library">
      <div className="panel-title">
        <span>技能库</span>
        <span className="pill">{filtered.length}</span>
      </div>
      <div style={{ padding: 10 }}>
        <input
          className="search"
          placeholder="搜索名称 / ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="panel-body">
        {[...groups.entries()].map(([group, list]) => (
          <div key={group}>
            <div className="group-label">
              {group} · {list.length}
            </div>
            {list.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`skill-item${selectedId === item.id ? ' active' : ''}`}
                onClick={() => onSelect(item.id)}
              >
                <span className="name">{item.name}</span>
                <span className="meta">{item.id}</span>
              </button>
            ))}
          </div>
        ))}
        {filtered.length === 0 && <div className="empty">没有匹配的技能</div>}
      </div>
    </aside>
  )
}
