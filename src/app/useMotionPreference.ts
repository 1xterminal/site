import { useState } from 'react'

export function readMotionPreference(): boolean {
  try {
    const preference = window.localStorage.getItem('portfolio-motion')
    if (preference === 'on' || preference === 'off') return preference === 'on'
  } catch {}
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function useMotionPreference() {
  const [motionOn, setMotionOn] = useState(readMotionPreference)
  function toggleMotion() {
    const next = !motionOn
    try {
      window.localStorage.setItem('portfolio-motion', next ? 'on' : 'off')
    } catch {}
    setMotionOn(next)
  }
  return { motionOn, toggleMotion }
}
