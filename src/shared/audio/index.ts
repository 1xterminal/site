export type NavigationSound = 'move' | 'select' | 'back'

let enabled = false
let context: AudioContext | undefined
let output: GainNode | undefined
let lastTick = -Infinity

export function setSoundEnabled(next: boolean) {
  enabled = next
  if (context && output && context.state !== 'closed') output.gain.setValueAtTime(next ? .16 : 0, context.currentTime)
}

export function unlockAudio() {
  if (!enabled || typeof AudioContext === 'undefined') return
  try {
    if (!context || context.state === 'closed') {
      context = new AudioContext()
      output = context.createGain()
      output.gain.value = .16
      output.connect(context.destination)
    }
    if (context.state === 'suspended') void context.resume().catch(() => {})
  } catch { context = undefined; output = undefined }
}

export function playNavigation(kind: NavigationSound) {
  if (!enabled || !context || !output || context.state !== 'running' || document.hidden) return
  const now = context.currentTime
  if (kind === 'move' && now - lastTick < .055) return
  lastTick = now
  function note(from: number, to: number, duration: number, delay = 0, level = .35, type: OscillatorType = 'sine') {
    if (!context || !output) return
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    const start = now + delay
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration)
    envelope.gain.setValueAtTime(.0001, start)
    envelope.gain.exponentialRampToValueAtTime(level, start + .006)
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration)
    const filter = kind === 'back' ? context.createBiquadFilter() : undefined
    if (filter) {
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2400, start)
      filter.frequency.exponentialRampToValueAtTime(500, start + duration)
      oscillator.connect(filter).connect(envelope)
    } else oscillator.connect(envelope)
    envelope.connect(output)
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); filter?.disconnect() }
    oscillator.start(start)
    oscillator.stop(start + duration + .01)
  }
  try {
    if (kind === 'move') { note(880, 1320, .045); note(1760, 1760, .06, 0, .04, 'triangle') }
    else if (kind === 'select') { note(587.33, 587.33, .35); note(880, 880, .35, .06, .25) }
    else note(880, 440, .18, 0, .25)
  } catch { setSoundEnabled(false) }
}
