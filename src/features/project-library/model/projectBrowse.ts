import { projects } from './projects.ts'

export const folders = ['All projects', 'Featured', 'Web projects', 'Recent']
export const collectionCount = folders.length
export const projectSorts = [{ value: 'updated', label: 'Updated date' }, { value: 'name', label: 'Name' }, { value: 'collection', label: 'Collection order' }] as const
export type ProjectSort = (typeof projectSorts)[number]['value']

export function collectionRow(offset: number) {
  return { y: offset, distance: Math.min(2, Math.abs(offset)) }
}

export function projectIndexAfterArrow(index: number, count: number, key: string) {
  if (count <= 0) return 0
  const current = Math.max(0, Math.min(count - 1, index))
  if (key === 'ArrowLeft') return Math.max(0, current - 1)
  if (key === 'ArrowRight') return Math.min(count - 1, current + 1)
  return current
}

export function collectionOffset(index: number, selected: number) {
  return (index - selected + folders.length + 2) % folders.length - 2
}

/** Rows that jumped across the wrap seam fade in place instead of sliding across the whole list. */
export function collectionWrapped(index: number, from: number, to: number) {
  return collectionOffset(index, to) - collectionOffset(index, from) !== -collectionOffset(to, from)
}

export type ArtworkDepth = { x: number; y: number; scale: number; opacity: number; dim: number; layer: number }
type Step = Omit<ArtworkDepth, 'layer'>
// x/y: centre offset in cover widths. Upcoming covers stay legible toward the edge; passed covers sink behind the collections.
const upcoming: readonly Step[] = [
  { x: 0, y: 0, scale: 1, opacity: 1, dim: 0 },
  { x: 1.02, y: -.02, scale: .64, opacity: .94, dim: .3 },
  { x: 1.66, y: -.04, scale: .5, opacity: .72, dim: .45 },
  { x: 2.16, y: -.05, scale: .42, opacity: .46, dim: .96 },
  { x: 2.58, y: -.06, scale: .36, opacity: .24, dim: .98 },
  { x: 2.94, y: -.07, scale: .32, opacity: 0, dim: .98 },
]
const passed: readonly Step[] = [
  upcoming[0],
  { x: -1, y: -.02, scale: .56, opacity: .5, dim: .92 },
  { x: -1.55, y: -.04, scale: .44, opacity: .2, dim: .97 },
  { x: -1.95, y: -.05, scale: .36, opacity: 0, dim: .98 },
]

export function artworkDepth(offset: number): ArtworkDepth {
  const steps = offset < 0 ? passed : upcoming
  const distance = Math.abs(Math.trunc(offset))
  return { ...steps[Math.min(distance, steps.length - 1)], layer: Math.max(0, 10 - distance) }
}

export function projectsForView(sort: ProjectSort, folder: number) {
  const collection = projects.filter(project => folder === 1 ? project.featured : folder === 2 ? project.kind.includes('Web') : true)
  if (sort === 'name') return collection.sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'updated' || folder === 3) return collection.sort((a, b) => b.updated.localeCompare(a.updated))
  return collection
}
