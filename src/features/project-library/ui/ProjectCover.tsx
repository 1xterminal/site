import type { Project } from '../model/projects'
import kostly from '../assets/covers/kostly.webp'
import iofestival from '../assets/covers/iofestival.webp'
import gainers from '../assets/covers/gainers.svg'
import monkeypos from '../assets/covers/monkeypos.png'
import breeze from '../assets/covers/breeze.png'
import './ProjectCover.css'

const logos: Record<string, { src: string; width: number; height: number }> = {
  kostly: { src: kostly, width: 1024, height: 1024 },
  iofestival: { src: iofestival, width: 200, height: 178 },
  gainers: { src: gainers, width: 108, height: 31 },
  monkeypos: { src: monkeypos, width: 390, height: 98 },
  breeze: { src: breeze, width: 593, height: 75 },
}

export default function ProjectCover({ project }: { project: Project }) {
  const logo = logos[project.id]
  return (
    <span className={'project-cover cover-' + project.id} aria-hidden="true">
      <img className="cover-logo" src={logo.src} width={logo.width} height={logo.height} alt="" decoding="async" />
    </span>
  )
}

