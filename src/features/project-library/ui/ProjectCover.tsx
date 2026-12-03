import type { Project } from '../model/projects'
import kostly from '../assets/covers/kostly.webp'
import iofestival from '../assets/covers/iofestival.webp'
import gainers from '../assets/covers/gainers.svg'
import monkeypos from '../assets/covers/monkeypos.png'
import breeze from '../assets/covers/breeze.png'
import './ProjectCover.css'

const logos: Record<string, string> = { kostly, iofestival, gainers, monkeypos, breeze }

export default function ProjectCover({ project }: { project: Project }) {
  return (
    <span className={'project-cover cover-' + project.id} aria-hidden="true">
      <img className="cover-logo" src={logos[project.id]} alt="" decoding="async" />
    </span>
  )
}

