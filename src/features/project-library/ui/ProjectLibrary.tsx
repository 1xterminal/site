import { useCallback, useEffect, useRef, type CSSProperties } from 'react'
import { BackControl, navigationFeedback } from '../../../shared/ui'
import type { LightAnchor } from '../../aero-background'
import LibraryMedia from './LibraryMedia'
import LibraryFooter from './LibraryFooter'
import LibrarySpotlight from './LibrarySpotlight'
import { collectionOffset, collectionRow, collectionWrapped, folders, projectSorts } from '../model/projectBrowse'
import { useLibraryNavigation } from '../hooks/useLibraryNavigation'
import './ProjectLibrary.css'

type Props = { active: boolean; onOpenProject: (id: string) => void; onBack: () => void; motionOn: boolean; onToggleMotion: () => void; soundOn: boolean; onToggleSound: () => void; collection: number; onCollectionChange: (collection: number) => void; onWaveAnchorChange: (anchor: LightAnchor) => void }

export default function ProjectLibrary({ active, onOpenProject, onBack, motionOn, onToggleMotion, soundOn, onToggleSound, collection, onCollectionChange, onWaveAnchorChange }: Props) {
  const back = useCallback((key?: string) => { navigationFeedback('back', key); onBack() }, [onBack])
  const openProject = useCallback((id: string, key?: string) => { navigationFeedback('select', key); onOpenProject(id) }, [onOpenProject])
  const { gridItem, setGridItem, folder, previousFolder, sort, gridRef, projects, selectedProject, onWheel, selectFolder, selectSort, projectDirection } = useLibraryNavigation(active, back, openProject, collection, onCollectionChange)
  const optionsRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const options = optionsRef.current
    return () => { if (options) options.open = false }
  }, [active])
  useEffect(() => {
    if (!active) return
    const grid = gridRef.current
    const section = grid?.closest('.project-library')
    if (!grid || !section) return
    function measure() {
      if (!grid || !section) return
      const rect = grid.getBoundingClientRect()
      onWaveAnchorChange({ x: (rect.left + rect.width * .5) / innerWidth, y: rect.bottom / innerHeight, width: rect.width / innerWidth })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    section.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    measure()
    return () => { observer.disconnect(); section.removeEventListener('scroll', measure); window.removeEventListener('resize', measure) }
  }, [active, gridRef, onWaveAnchorChange])

  return (
    <section className="project-library" aria-label="Project library" onWheel={onWheel}>
      <header className="library-toolbar">
        <BackControl onBack={() => back()} label="Back to Start" />
        <h1 data-label="projects" aria-label="projects">projects</h1>
      </header>
      <nav className="library-folders" aria-label="Project collections">
        {folders.map((name, index) => {
          const offset = collectionOffset(index, folder)
          const row = collectionRow(offset)
          return <button type="button" key={name} aria-label={name} data-collection={index} data-distance={row.distance} className={(folder === index ? 'active' : '') + (collectionWrapped(index, previousFolder, folder) ? ' collection-wrapped' : '')}
            style={{ '--collection-row': row.y, '--collection-indent': folder === index ? 4 : row.distance === 2 ? 0 : 2 } as CSSProperties}
            aria-current={folder === index ? 'page' : undefined} onClick={() => selectFolder(index)}>
            <span data-label={name}>{name}</span>
          </button>
        })}
      </nav>
      <details className="library-browse" ref={optionsRef} onKeyDown={event => {
        if (event.key === 'Escape' && optionsRef.current?.open) {
          event.preventDefault(); event.stopPropagation(); optionsRef.current.open = false
          optionsRef.current.querySelector('summary')?.focus()
        }
      }}>
        <summary>Browse options</summary>
        <div className="library-options-sheet">
          <label>Sort projects<select className="library-sort" value={sort} onChange={event => selectSort(event.currentTarget.value)}>
            {projectSorts.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select></label>
          <span>{projects.length} projects · {folders[folder].toLowerCase()}</span>
        </div>
      </details>
      <div className="library-media-stage">
        <LibraryMedia gridItem={gridItem} gridRef={gridRef} projects={projects}
          onSelectProject={setGridItem} onOpenProject={(index, key) => openProject(projects[index].id, key)} />
      </div>
      <LibrarySpotlight viewName={folders[folder]} selectedProject={selectedProject} direction={projectDirection}
        onOpen={key => { if (selectedProject) openProject(selectedProject.id, key) }} />
      <LibraryFooter gridItem={gridItem} projectCount={projects.length}
        motionOn={motionOn} onPrevious={() => setGridItem(current => Math.max(0, current - 1))}
        onNext={() => setGridItem(current => Math.min(projects.length - 1, current + 1))}
        onToggleMotion={onToggleMotion} soundOn={soundOn} onToggleSound={onToggleSound} />
    </section>
  )
}
