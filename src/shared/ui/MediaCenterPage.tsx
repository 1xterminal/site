import { useEffect, useRef, type ReactNode } from 'react'
import BackControl from './BackControl'
import { navigationFeedback } from './navigationFeedback'
import './MediaCenterPage.css'

type Props = { title: string; kicker: string; onBack: () => void; summary?: string; actions?: ReactNode; children: ReactNode }

export default function MediaCenterPage({ title, kicker, onBack, summary, actions, children }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const trigger = document.activeElement
    titleRef.current?.focus({ preventScroll: true })
    return () => {
      queueMicrotask(() => { if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true }) })
    }
  }, [])
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === 'Escape' || event.key === 'Backspace') { event.preventDefault(); navigationFeedback('back', event.key); onBack() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onBack])

  return (
    <section className="media-page" aria-label={title}>
      <BackControl onBack={() => { navigationFeedback('back'); onBack() }} />
      <header className="page-heading"><p>{kicker}</p><h1 tabIndex={-1} ref={titleRef}>{title}</h1>
        {summary && <p className="page-summary">{summary}</p>}
        {actions}
      </header>
      <div className="page-body">
        <div className="page-copy">{children}</div>
      </div>
    </section>
  )
}
