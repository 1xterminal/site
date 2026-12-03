import { MediaCenterPage } from '../../../shared/ui'
import { contactProfileUrl } from '../../../shared/contact'
import { projects } from '../model/projects'
import ProjectGallery from './ProjectGallery'
import './ProjectDetails.css'

export default function ProjectDetails({ id, onBack }: { id: string; onBack: () => void }) {
  const project = projects.find(item => item.id === id)
  return (
    <MediaCenterPage title={project?.name ?? 'Project not found'} kicker={project ? project.scope + ' · ' + project.kind + ' · ' + project.updated.slice(0, 4) : 'Project library'} onBack={onBack}
      summary={project?.summary} actions={project && <div className="page-links project-links">
        {project.demo && <a className="primary-link" href={project.demo} target="_blank" rel="noreferrer">{project.id === 'iofestival' ? 'Event archive' : 'Open web app'} <span aria-hidden="true">↗</span></a>}
        <a href={project.source} target="_blank" rel="noreferrer">View source <span aria-hidden="true">↗</span></a>
      </div>}>
      {project ? <>
        <ProjectGallery project={project} />
        <h2>The project</h2><p>{project.contribution}</p>
        <ul>{project.highlights.map(highlight => <li key={highlight}>{highlight}</li>)}</ul>
        <h2>How it works</h2><p>{project.decision}</p>
        <p className="page-stack" aria-label="Technology stack">{project.stack.join(' · ')}</p>
        <p className="project-contact"><a href={contactProfileUrl} target="_blank" rel="noreferrer">1xterminal on GitHub <span aria-hidden="true">↗</span></a></p>
      </> : <p>This project is not in the collection. Use Back to return to the library.</p>}
    </MediaCenterPage>
  )
}
