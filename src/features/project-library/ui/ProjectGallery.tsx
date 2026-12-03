import { AssetSlot } from '../../../shared/ui'
import type { Project } from '../model/projects'
import kostlyDashboard from '../assets/screenshots/kostly-dashboard.webp'
import monkeyposDashboard from '../assets/screenshots/monkeypos-dashboard.webp'
import breezeForecast from '../assets/screenshots/breeze-forecast.webp'
import gainersDaily from '../assets/screenshots/gainers-daily.webp'
import gainersLogin from '../assets/screenshots/gainers-login.webp'

const images: Partial<Record<string, string>> = {
  'kostly-dashboard': kostlyDashboard,
  'monkeypos-dashboard': monkeyposDashboard,
  'breeze-forecast': breezeForecast,
  'gainers-daily': gainersDaily,
  'gainers-login': gainersLogin,
}

export default function ProjectGallery({ project }: { project: Project }) {
  const screenshots = project.screenshots.flatMap(shot => {
    const src = images[project.id + '-' + shot.id]
    return src ? [{ ...shot, src }] : []
  })
  if (!screenshots.length) return null
  return <section className="project-gallery-section" aria-label={project.name + ' screenshots'}>
    <h2>Inside {project.name}</h2>
    <div className="project-gallery">{screenshots.map(shot => <AssetSlot key={shot.id}
      src={shot.src} label={shot.title} caption={shot.caption} portrait={shot.portrait} />)}</div>
  </section>
}
