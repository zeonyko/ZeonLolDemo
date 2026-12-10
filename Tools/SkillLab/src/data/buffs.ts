export interface BuffInfo {
  id: number
  name: string
}

const buffModules = import.meta.glob<{
  Logic?: { BuffId?: number; Name?: string }
}>('../../../../Config/Buffs/Buff_*.json', {
  eager: true,
  import: 'default',
})

export function loadBuffCatalog(): Map<number, BuffInfo> {
  const map = new Map<number, BuffInfo>()
  for (const file of Object.values(buffModules)) {
    const id = file?.Logic?.BuffId
    if (id == null) continue
    map.set(id, { id, name: file.Logic?.Name || `Buff ${id}` })
  }
  return map
}

export const buffCatalog = loadBuffCatalog()

export function buffName(id: number): string {
  return buffCatalog.get(id)?.name ?? `Buff ${id}`
}
