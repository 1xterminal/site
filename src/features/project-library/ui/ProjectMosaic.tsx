import { projectsForView } from '../model/projectBrowse'
import ProjectCover from './ProjectCover'

export default function ProjectMosaic({ collection = 0 }: { collection?: number }) {
  const [latest, ...rest] = projectsForView('updated', collection).slice(0, 5)
  const covers = [...rest.slice(0, 2), ...(latest ? [latest] : []), ...rest.slice(2)]
  return <span className="project-mosaic">{covers.map(project => <ProjectCover key={project.id} project={project} />)}</span>
}
