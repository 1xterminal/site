import { Activity, useEffect, useState } from 'react'
import { Menu, MenuDetails } from '../features/portfolio-menu'
import { ProjectLibrary, ProjectDetails, collectionCount } from '../features/project-library'
import { AeroBackground, type LightAnchor } from '../features/aero-background'
import { navigateScreen, useScreenNavigation } from './useScreenNavigation'
import { useMotionPreference } from './useMotionPreference'
import { useSoundPreference } from './useSoundPreference'
import './App.css'

function readCollection() {
  try {
    const saved = Number(window.localStorage.getItem('portfolio-collection'))
    return Number.isInteger(saved) && saved >= 0 && saved < collectionCount ? saved : 0
  } catch { return 0 }
}

function App() {
  const { motionOn, toggleMotion } = useMotionPreference()
  const { soundOn, toggleSound } = useSoundPreference()
  const [waveAnchor, setWaveAnchor] = useState<LightAnchor>()
  const screen = useScreenNavigation(motionOn)
  const [collection, setCollection] = useState(readCollection)
  useEffect(() => {
    try { window.localStorage.setItem('portfolio-collection', String(collection)) } catch {}
  }, [collection])

  function openLibrary(next: number) {
    setCollection(next)
    navigateScreen('projects')
  }

  return (
    <main className={'media-center' + (motionOn ? '' : ' motion-off') + (typeof document.startViewTransition === 'function' ? '' : ' page-motion-fallback')} aria-label="1xterminal portfolio">
      <AeroBackground library={screen.startsWith('projects')} motionOn={motionOn} anchor={screen === 'projects' ? waveAnchor : undefined} />
      <Activity mode={screen === 'menu' ? 'visible' : 'hidden'}>
        <Menu active={screen === 'menu'} onOpenLibrary={openLibrary} onOpenDetail={id => navigateScreen(`info/${id}`)} motionOn={motionOn} onToggleMotion={toggleMotion} soundOn={soundOn} onToggleSound={toggleSound} />
      </Activity>
      <Activity mode={screen === 'projects' ? 'visible' : 'hidden'}>
        <ProjectLibrary active={screen === 'projects'} onBack={() => navigateScreen('menu')} onOpenProject={id => navigateScreen(`projects/${id}`)} motionOn={motionOn} onToggleMotion={toggleMotion} soundOn={soundOn} onToggleSound={toggleSound} collection={collection} onCollectionChange={setCollection} onWaveAnchorChange={setWaveAnchor} />
      </Activity>
      {screen.startsWith('projects/') && <ProjectDetails key={screen} id={screen.slice(9)} onBack={() => navigateScreen('projects')} />}
      {screen.startsWith('info/') && <MenuDetails key={screen} id={screen.slice(5)} onBack={() => navigateScreen('menu')} />}
    </main>
  )
}

export default App
