import { useEffect, useRef } from 'react'
import ribbons from '../assets/ribbons.svg'
import aurora from '../assets/aurora.webp'
import { startSilkWave } from '../silkWave'
import type { LightAnchor } from '../lightTrail'
import './AeroBackground.css'

export default function AeroBackground({ library = false, motionOn = false, anchor }: { library?: boolean; motionOn?: boolean; anchor?: LightAnchor }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof startSilkWave>>(undefined)
  useEffect(() => {
    try { if (ref.current) renderer.current = startSilkWave(ref.current) } catch {}
    return () => { renderer.current?.dispose(); renderer.current = undefined }
  }, [])
  useEffect(() => { renderer.current?.update(library, motionOn, anchor) }, [library, motionOn, anchor])

  return <div className="aero-background" data-library={library} aria-hidden="true">
    <img className="aero-art" src={aurora} alt="" width="1672" height="941" decoding="async" draggable={false} />
    <canvas className="silk-wave" ref={ref} />
    <img className="aero-ribbons" src={ribbons} alt="" width="1600" height="540" decoding="async" draggable={false} />
  </div>
}
