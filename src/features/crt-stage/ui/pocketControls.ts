import { navigationFeedback } from '../../../shared/ui'

export type PocketScreen = 'menu' | 'projects' | 'detail'

export const POCKET_CONTROLS = [
  ['Up', 'Up'], ['Down', 'Down'], ['Left', 'Left'], ['Right', 'Right'],
  ['OK', 'Open selected'], ['Back', 'Back'], ['Home', 'Home'],
] as const

export type PocketCommand = (typeof POCKET_CONTROLS)[number][0]

export function pocketCommandForMesh(name: string): PocketCommand | undefined {
  return POCKET_CONTROLS.find(([command]) => name === 'SM_Pocket_Btn_' + command)?.[0]
}

/** Route hardware through the same input handlers as keyboard and touch. */
export function pressPocketControl(
  command: PocketCommand, screen: PocketScreen, surface: HTMLElement, onBack?: () => void, onHome?: () => void,
): void {
  if (screen === 'detail') return
  if (command === 'Back' || command === 'Home') {
    if (screen === 'menu') return
    navigationFeedback('back', 'Escape')
    if (command === 'Back') onBack?.()
    else onHome?.()
    return
  }
  if (command === 'OK') {
    surface.querySelector<HTMLButtonElement>(screen === 'menu' ? '.tv-rail:not([inert]) .rail-option.selected' : '.project-card.focused')?.click()
    return
  }
  const folder = screen === 'projects' && (command === 'Up' || command === 'Down')
    ? surface.querySelector('.library-folders .active') : null
  const target = folder ?? window
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Arrow' + command, bubbles: true, cancelable: true }))
}
