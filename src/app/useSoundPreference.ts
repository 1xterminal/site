import { useEffect, useState } from 'react'
import { setSoundEnabled, unlockAudio } from '../shared/audio'

export function useSoundPreference() {
  const [soundOn, setSoundOn] = useState(() => {
    try { return window.localStorage.getItem('portfolio-sound') === 'on' } catch { return false }
  })
  useEffect(() => {
    setSoundEnabled(soundOn)
    if (soundOn) {
      window.addEventListener('pointerdown', unlockAudio, { capture: true })
      window.addEventListener('keydown', unlockAudio, { capture: true })
    }
    return () => {
      setSoundEnabled(false)
      window.removeEventListener('pointerdown', unlockAudio, { capture: true })
      window.removeEventListener('keydown', unlockAudio, { capture: true })
    }
  }, [soundOn])
  function toggleSound() {
    const next = !soundOn
    setSoundEnabled(next)
    if (next) unlockAudio()
    try { window.localStorage.setItem('portfolio-sound', next ? 'on' : 'off') } catch {}
    setSoundOn(next)
  }
  return { soundOn, toggleSound }
}
