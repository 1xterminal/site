import { memo, useId, type ReactNode } from 'react'
import { ProjectMosaic } from '../../project-library'
import { sections } from '../model/menuData'

const artwork: Record<string, ReactNode> = {
  Featured: <><path d="m32 5 7.2 18.7 20 .9-15.6 12.5 5.2 19.4L32 45.4 15.2 56.5 20.4 37 4.8 24.6l20-.9Z" /><path className="icon-light" opacity=".2" d="M32 5v40.4L4.8 24.6l20-.9Z" /></>,
  'Web projects': <><rect className="icon-cut" x="13" y="8" width="47" height="34" rx="4" /><rect x="4" y="18" width="47" height="36" rx="4" /><path className="icon-seam" d="M4 28h47" /><circle className="icon-light" cx="11" cy="23" r="2" /><circle className="icon-light" cx="18" cy="23" r="2" /><path className="icon-inset" d="M10 34h35v14H10Z" /></>,
  collection: <><rect x="5" y="12" width="54" height="40" rx="2" /><path className="icon-inset" d="M9 16h29v32H9zM42 16h13v14H42zM42 34h13v14H42z" /></>,
  About: <><circle cx="32" cy="32" r="27" /><circle className="icon-inset" cx="32" cy="32" r="23" /><circle className="icon-light" cx="32" cy="24" r="8" /><path className="icon-light" d="M18 46c0-16 28-16 28 0Z" /></>,
  Approach: <><circle cx="32" cy="32" r="26" /><circle className="icon-inset" cx="32" cy="32" r="21" /><path className="icon-light" d="m43 16-6 21-17 11 6-21Z" /><path className="icon-cut" d="m43 16-11 16-12 16 17-11Z" /></>,
  Web: <><rect x="4" y="8" width="56" height="39" rx="3" /><rect className="icon-inset" x="8" y="12" width="48" height="30" rx="1" /><path d="M28 47h8v7h12v4H16v-4h12Z" /><path className="icon-line" d="m23 21-7 6 7 6m18-12 7 6-7 6m-7-14-4 17" /></>,
  Mobile: <><rect x="16" y="3" width="32" height="58" rx="5" /><rect className="icon-inset" x="20" y="12" width="24" height="38" rx="1" /><path className="icon-cut" d="M28 7h8v2h-8Z" /><circle className="icon-inset" cx="32" cy="55" r="3" /></>,
  Backend: <><path d="M10 14v36c0 15 44 15 44 0V14Z" /><ellipse className="icon-light" cx="32" cy="14" rx="22" ry="9" /><path className="icon-seam" d="M10 27c0 12 44 12 44 0M10 39c0 12 44 12 44 0" /></>,
  GitHub: <><circle cx="32" cy="32" r="27" /><circle className="icon-inset" cx="32" cy="32" r="23" /><path className="icon-line" d="M23 18v28m0-11c19 0 18-6 18-17" /><g className="icon-light"><circle cx="23" cy="18" r="4" /><circle cx="23" cy="46" r="4" /><circle cx="41" cy="18" r="4" /></g></>,
}

function MediaIcon({ name }: { name: string }) {
  const id = useId()
  return <svg className="tile-icon" viewBox="0 0 64 64" fill={'url(#' + id + ')'} aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2=".25" y2="1"><stop stopColor="#f2faff" /><stop offset=".45" stopColor="#b8d6e9" /><stop offset="1" stopColor="#6089b1" /></linearGradient>
      <linearGradient id={id + '-sheen'}><stop stopColor="white" stopOpacity="0" /><stop offset=".5" stopColor="white" /><stop offset="1" stopColor="white" stopOpacity="0" /></linearGradient>
      <mask id={id + '-mask'} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64" style={{ maskType: 'alpha' }}><use href={'#' + id + '-art'} /></mask>
    </defs>
    <g id={id + '-art'}>{artwork[name]}</g>
    <g mask={'url(#' + id + '-mask)'}>
      <path className="icon-sheen" fill={'url(#' + id + '-sheen)'} d="M-24 0H-8L24 64H8Z" />
    </g>
  </svg>
}

export default memo(function TileArt({ name }: { name: string }) {
  const collection = sections.Projects.indexOf(name)
  return (
    <>
      <span className="compact-art" aria-hidden="true">
        <MediaIcon name={collection >= 0 && name !== 'Featured' && name !== 'Web projects' ? 'collection' : name} />
      </span>
      <span className="expanded-art" aria-hidden="true">
        {collection >= 0 ? <ProjectMosaic collection={collection} /> : <span className="section-emblem"><MediaIcon name={name} /><span>{name === 'GitHub' || name === 'About' ? '1xterminal' : name}</span></span>}
      </span>
    </>
  )
})
