import type { Project } from '../model/projects'

type Props = {
  viewName: string
  selectedProject?: Project
  direction: number
  onOpen: (key?: string) => void
}

export default function LibrarySpotlight({ viewName, selectedProject, direction, onOpen }: Props) {
  return (
    <aside className="library-spotlight" aria-label="Project selection">
      <div className="project-spotlight">
        <div aria-live="polite" aria-atomic="true">
          <div key={selectedProject?.id ?? viewName} className="spotlight-copy" data-direction={direction}>
            <h2>{selectedProject?.name ?? viewName}</h2>
            {selectedProject && <p className="spotlight-scope">{selectedProject.scope} · {selectedProject.kind} · {selectedProject.updated.slice(0, 4)}</p>}
            <p className="spotlight-description">{selectedProject?.summary ?? 'No projects in this view. Choose another collection.'}</p>
          </div>
        </div>
        {selectedProject && <button type="button" onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); onOpen(event.key) } }} onClick={() => onOpen()}>Explore project
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
        </button>}
      </div>
    </aside>
  )
}
