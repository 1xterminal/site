import { useCallback, useEffect, useRef, useState, type WheelEvent } from 'react'
import { categories, sections } from '../model/menuData'
import { navigationFeedback } from '../../../shared/ui'

export function useMenuNavigation(active: boolean, onOpenLibrary: (collection: number) => void, onOpenDetail: (id: string) => void, motionOn: boolean) {
  const [category, setCategory] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem('portfolio-category') ?? 1)
      return Number.isInteger(saved) && saved >= 0 && saved < categories.length ? saved : 1
    } catch { return 1 }
  })
  const [direction, setDirection] = useState(1)
  const [departing, setDeparting] = useState<{ category: number; item: number; direction: number } | null>(null)
  const [item, setItem] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem('portfolio-menu-item'))
      return Number.isInteger(saved) && saved >= 0 && saved < sections[categories[category]].length ? saved : 0
    } catch { return 0 }
  })
  const wheelTime = useRef(0)
  const menuRef = useRef<HTMLDivElement>(null)
  const focusSelection = useRef(false)
  const activeCategory = categories[category]
  const items = sections[activeCategory]
  const selectedItem = useRef(item)
  useEffect(() => { selectedItem.current = item }, [item])

  useEffect(() => {
    try {
      window.localStorage.setItem('portfolio-category', String(category))
      window.localStorage.setItem('portfolio-menu-item', String(item))
    } catch {}
  }, [category, item])


  const selectCategory = useCallback((next: number, key?: string) => {
    const target = Math.max(0, Math.min(categories.length - 1, next))
    if (target === category) return
    navigationFeedback('move', key)
    const nextDirection = target > category ? 1 : -1
    const animateRail = motionOn && (document.documentElement.dataset.crtDesk === 'true' || !window.matchMedia('(max-width: 600px), (max-height: 550px)').matches)
    setDeparting(animateRail ? { category, item, direction: nextDirection } : null)
    setDirection(nextDirection)
    setCategory(target)
    setItem(0)
    selectedItem.current = 0
    focusSelection.current = true
  }, [category, item, motionOn])

  const selectItem = useCallback((next: number, key?: string, quiet = false) => {
    const target = Math.max(0, Math.min(items.length - 1, next))
    if (target === selectedItem.current) return
    selectedItem.current = target
    setItem(target)
    if (!quiet) navigationFeedback('move', key)
  }, [items.length])

  const openItem = useCallback((index = item, key?: string) => {
    navigationFeedback('select', key)
    setItem(index)
    if (activeCategory === 'Projects') onOpenLibrary(index)
    else onOpenDetail(items[index].toLowerCase())
  }, [activeCategory, item, items, onOpenDetail, onOpenLibrary])

  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof HTMLElement && !event.target.closest('.categories, .tv-rail') && event.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        selectCategory(category + (event.key === 'ArrowDown' ? 1 : -1), event.key)
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const next = Math.max(0, Math.min(items.length - 1, item + (event.key === 'ArrowRight' ? 1 : -1)))
        selectItem(next, event.key)
        menuRef.current?.querySelectorAll<HTMLButtonElement>('.tv-rail:not([inert]) .rail-option')[next]?.focus({ preventScroll: true })
      } else if (event.key === 'Enter') {
        if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea')) return
        event.preventDefault()
        openItem(item, event.key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, activeCategory, category, item, items, onOpenLibrary, onOpenDetail, selectCategory, selectItem, openItem])

  const lastActive = useRef(false)
  const lastCategory = useRef(category)
  useEffect(() => {
    if (!active) { lastActive.current = false; return }
    const selected = menuRef.current?.querySelector<HTMLButtonElement>('.tv-rail:not([inert]) .rail-option.selected')
    if (!lastActive.current || focusSelection.current || lastCategory.current !== category) {
      selected?.focus({ preventScroll: true })
      focusSelection.current = false
    }
    lastActive.current = true
    lastCategory.current = category
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: motionOn ? 'smooth' : 'instant' })
  }, [active, category, item, motionOn])

  function onWheel(event: WheelEvent) {
    if (event.currentTarget.scrollHeight > event.currentTarget.clientHeight) return
    if (!active || Date.now() - wheelTime.current < 220) return
    if (Math.abs(event.deltaY) < 8 && Math.abs(event.deltaX) < 8) return
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) return
    wheelTime.current = Date.now()
    if ((event.target as HTMLElement).closest('.tv-rail')) {
      focusSelection.current = true
      selectItem(item + (event.deltaX > 0 || event.deltaY > 0 ? 1 : -1))
    } else selectCategory(category + (event.deltaY > 0 ? 1 : -1))
  }

  function finishDeparture() { setDeparting(current => current === departing ? null : current) }
  return { category, direction, departing, finishDeparture, item, activeCategory, items, menuRef, selectCategory, selectItem, openItem, onWheel }
}
