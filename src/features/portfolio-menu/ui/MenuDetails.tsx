import { MediaCenterPage } from '../../../shared/ui'
import { details } from '../model/menuData'

export default function MenuDetails({ id, onBack }: { id: string; onBack: () => void }) {
  const name = Object.keys(details).find(key => key.toLowerCase() === id)
  const content = name ? details[name] : undefined
  return (
    <MediaCenterPage title={name ?? 'Page not found'} kicker={content?.kicker ?? 'Portfolio'} onBack={onBack}>
      {content ? <>
        {content.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        {content.link && <div className="page-links"><a href={content.link.href}
          target={content.link.href.startsWith('https:') ? '_blank' : undefined} rel="noreferrer">{content.link.label} <span aria-hidden="true">↗</span></a></div>}
      </> : <p>This page is not in the portfolio. Use Back to return to Start.</p>}
    </MediaCenterPage>
  )
}
