import { Keycap } from '../../../shared/ui'
type Props = {
  gridItem: number
  projectCount: number
  motionOn: boolean
  onPrevious: () => void
  onNext: () => void
  onToggleMotion: () => void
  soundOn: boolean
  onToggleSound: () => void
}

export default function LibraryFooter({ gridItem, projectCount, motionOn, onPrevious, onNext, onToggleMotion, soundOn, onToggleSound }: Props) {
  return <footer className="library-footer">
    <div className="library-controls">
      <button className="transport-button" type="button" aria-label="Previous project" disabled={gridItem === 0 || !projectCount} onClick={onPrevious}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
      </button>
      <span className="library-count" aria-label={'Project ' + (projectCount ? gridItem + 1 : 0) + ' of ' + projectCount}>{projectCount ? gridItem + 1 : 0} / {projectCount}</span>
      <button className="transport-button" type="button" aria-label="Next project" disabled={gridItem >= projectCount - 1} onClick={onNext}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>
      </button>
      <button className="motion-control" type="button" aria-pressed={motionOn} onClick={onToggleMotion}>Motion {motionOn ? 'on' : 'off'}</button>
      <button className="motion-control" type="button" aria-pressed={soundOn} onClick={onToggleSound}>Sound {soundOn ? 'on' : 'off'}</button>
    </div>
    <span className="library-keyboard"><Keycap code="ArrowLeft" /><Keycap code="ArrowRight" /><Keycap code="ArrowUp" /><Keycap code="ArrowDown" /> to browse · <Keycap code="Enter" /> to explore · <Keycap code="Escape" /> for home</span>
    <span className="library-touch">Swipe to browse · tap selected cover to open</span>
  </footer>
}
