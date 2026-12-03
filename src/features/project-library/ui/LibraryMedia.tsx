import { useRef, type CSSProperties, type RefObject } from 'react'
import type { Project } from '../model/projects'
import { artworkDepth } from '../model/projectBrowse'
import ProjectCover from './ProjectCover'

type Props = {
  gridItem: number
  gridRef?: RefObject<HTMLDivElement | null>
  projects: readonly Project[]
  onSelectProject: (index: number) => void
  onOpenProject: (index: number, key?: string) => void
}

export default function LibraryMedia({ gridItem, gridRef, projects, onSelectProject, onOpenProject }: Props) {
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null)
  const selectedOnPointerDown = useRef<number | null>(null)
  const swiped = useRef(false)
  return (
    <div className="library-media" style={{ viewTransitionName: 'library-wall' }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
        // Focus selects a neighbour before click; only open covers that were already selected.
        selectedOnPointerDown.current = gridItem
        swiped.current = false
      }}
      onPointerMove={event => {
        const start = gesture.current
        if (start?.id === event.pointerId && Math.abs(event.clientX - start.x) > 12 && Math.abs(event.clientX - start.x) > Math.abs(event.clientY - start.y)) event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerCancel={() => { gesture.current = null; selectedOnPointerDown.current = null }}
      onPointerUp={event => {
        const start = gesture.current
        gesture.current = null
        if (!start || start.id !== event.pointerId) return
        const dx = event.clientX - start.x
        if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(event.clientY - start.y)) return
        swiped.current = true
        onSelectProject(Math.max(0, Math.min(projects.length - 1, gridItem + (dx < 0 ? 1 : -1))))
      }}
      onClickCapture={event => { if (swiped.current) { event.preventDefault(); event.stopPropagation(); swiped.current = false } }}>
      <div className="project-grid" aria-label="Projects" ref={gridRef}>
        {projects.map((project, index) => {
          const depth = artworkDepth(index - gridItem)
          return (
            <button className={'project-card' + (gridItem === index ? ' focused' : '')}
              type="button" key={project.id} aria-label={'Select ' + project.name}
              style={{ '--project-x': depth.x, '--project-y': depth.y, '--project-scale': depth.scale, '--project-opacity': depth.opacity, '--project-dim': depth.dim, zIndex: depth.layer } as CSSProperties}
              aria-current={gridItem === index ? 'true' : undefined}
              onFocus={() => onSelectProject(index)}
              onClick={event => {
                event.currentTarget.focus({ preventScroll: true })
                if (event.detail === 0 || selectedOnPointerDown.current === index) onOpenProject(index)
                else onSelectProject(index)
                selectedOnPointerDown.current = null
              }}
              onKeyDown={event => {
                if (event.key === 'Enter') { event.preventDefault(); onOpenProject(index, event.key) }
              }}>
              <ProjectCover project={project} />
            </button>
        )})}
      </div>
    </div>
  )
}
