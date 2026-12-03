import { useCallback, useEffect, useMemo, useRef, useState, type WheelEvent } from 'react'
import { folders, projectIndexAfterArrow, projectsForView, type ProjectSort } from '../model/projectBrowse'
import { navigationFeedback } from '../../../shared/ui'

export function useLibraryNavigation(active: boolean, onBack: (key?: string) => void, onOpen: (id: string, key?: string) => void, collection: number, onCollectionChange: (collection: number) => void) {
  const [selectedId, setSelectedId] = useState(() => {
    try { return window.localStorage.getItem('portfolio-project') ?? 'kostly' } catch { return 'kostly' }
  })
  const folder = collection
  const [sort, setSort] = useState<ProjectSort>(() => {
    try {
      const saved = window.localStorage.getItem('portfolio-project-sort')
      return saved === 'name' || saved === 'collection' ? saved : 'updated'
    } catch { return 'updated' }
  })
  const wheelTime = useRef(0)
  const gridRef = useRef<HTMLDivElement>(null)
  const focusSelection = useRef(false)
  const projects = useMemo(() => projectsForView(sort, folder), [sort, folder])
  const gridItem = Math.max(0, projects.findIndex(project => project.id === selectedId))
  const selectedProject = projects[gridItem]
  const chosen = useRef(gridItem)
  useEffect(() => { chosen.current = gridItem }, [gridItem])
  const [projectDirection, setProjectDirection] = useState(1)
  const [previousFolder, setPreviousFolder] = useState(folder)
  const selectFolder = useCallback((index: number, key?: string) => {
    if (!Number.isInteger(index) || index < 0 || index >= folders.length || index === folder) return
    navigationFeedback('move', key)
    setPreviousFolder(folder)
    onCollectionChange(index)
  }, [folder, onCollectionChange])

  const choose = useCallback((index: number, key?: string) => {
    const next = Math.max(0, Math.min(projects.length - 1, index))
    const project = projects[next]
    if (!project || next === chosen.current) return
    chosen.current = next
    navigationFeedback('move', key)
    setProjectDirection(next > gridItem ? 1 : -1)
    setSelectedId(project.id)
  }, [gridItem, projects])

  function setGridItem(next: number | ((current: number) => number)) {
    choose(typeof next === 'function' ? next(gridItem) : next)
  }

  useEffect(() => {
    try {
      window.localStorage.setItem('portfolio-project-sort', sort)
      window.localStorage.setItem('portfolio-project', selectedId)
    } catch {}
  }, [sort, selectedId])

  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.defaultPrevented) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === 'Escape' || event.key === 'Backspace') { event.preventDefault(); onBack(event.key) }
      else if (event.key === 'Enter') {
        if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea, summary')) return
        event.preventDefault()
        if (selectedProject) onOpen(selectedProject.id, event.key)
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        const target = event.target instanceof HTMLElement ? event.target : null
        const menu = target?.closest('.library-folders')
        if (!menu && target?.closest('button, a, summary') && !target.closest('.project-grid')) return
        event.preventDefault()
        if (menu && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          const next = (folder + (event.key === 'ArrowDown' ? 1 : -1) + folders.length) % folders.length
          selectFolder(next, event.key)
          menu.querySelector<HTMLButtonElement>('[data-collection="' + next + '"]')?.focus({ preventScroll: true })
          return
        }
        if (menu) {
          const button = gridRef.current?.querySelector<HTMLButtonElement>('.project-card.focused')
          if (button) { button.focus({ preventScroll: true }); navigationFeedback('move', event.key) }
          return
        }
        if (event.key === 'ArrowUp') {
          document.querySelector<HTMLButtonElement>('.project-library .library-folders .active')?.focus({ preventScroll: true })
          navigationFeedback('move', event.key)
          return
        }
        if (event.key === 'ArrowDown') return
        const next = projectIndexAfterArrow(gridItem, projects.length, event.key)
        choose(next, event.key)
        gridRef.current?.querySelectorAll<HTMLButtonElement>('.project-card')[next]?.focus({ preventScroll: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, choose, folder, gridItem, onBack, onOpen, projects, selectedProject, selectFolder])

  useEffect(() => {
    if (!active) return
    gridRef.current?.querySelector<HTMLButtonElement>('.project-card.focused')?.focus({ preventScroll: true })
  }, [active])

  // Covers move by transform, so the clipped stage itself must never scroll (Tab focus can nudge it).
  useEffect(() => {
    if (!active) return
    const grid = gridRef.current
    const stage = grid?.parentElement
    if (focusSelection.current) { grid?.querySelector<HTMLButtonElement>('.project-card.focused')?.focus({ preventScroll: true }); focusSelection.current = false }
    if (!stage) return
    const settle = () => stage.scrollTo({ left: 0, top: 0, behavior: 'instant' })
    settle()
    stage.addEventListener('scroll', settle)
    return () => stage.removeEventListener('scroll', settle)
  }, [active, gridItem, sort, folder])

  function selectSort(value: string) {
    if (value !== 'name' && value !== 'updated' && value !== 'collection') return
    if (value === sort) return
    navigationFeedback('move')
    setSort(value)
  }

  function onWheel(event: WheelEvent) {
    if (event.currentTarget.scrollHeight > event.currentTarget.clientHeight) return
    if (!active || Date.now() - wheelTime.current < 220 || Math.max(Math.abs(event.deltaY), Math.abs(event.deltaX)) < 8) return
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
    const step = (horizontal ? event.deltaX : event.deltaY) > 0 ? 1 : -1
    const target = event.target as HTMLElement
    if (target.closest('.library-media')) {
      wheelTime.current = Date.now()
      focusSelection.current = true
      choose(gridItem + step)
    } else if (!horizontal && !event.shiftKey && target.closest('.library-folders')) {
      wheelTime.current = Date.now()
      selectFolder((folder + step + folders.length) % folders.length)
    }
  }

  return { gridItem, setGridItem, folder, previousFolder, sort, gridRef, projects, selectedProject, onWheel, selectFolder, selectSort, projectDirection }
}
