import './Keycap.css'

const labels = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Escape: 'Esc' } as const
const names = { ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Enter: 'Enter', Escape: 'Escape' }

export default function Keycap({ code }: { code: keyof typeof labels }) {
  return <kbd className="keycap" data-key={code} aria-label={names[code]}>{labels[code]}</kbd>
}
