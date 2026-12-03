import type { CSSProperties } from 'react'
import TileArt from './TileArt'
import { contactProfileUrl } from '../../../shared/contact'
import { Keycap } from '../../../shared/ui'
import { categories, sections } from '../model/menuData'
import { useMenuNavigation } from '../hooks/useMenuNavigation'
import './Menu.css'

type Props = { active: boolean; onOpenDetail: (id: string) => void; onOpenLibrary: (collection: number) => void; motionOn: boolean; onToggleMotion: () => void; soundOn: boolean; onToggleSound: () => void }
type RailProps = { category: string; items: readonly string[]; item: number; direction: number; entering?: boolean; leaving?: boolean; onExit?: () => void; selectItem: (index: number, key?: string, quiet?: boolean) => void; openItem: (index: number, key?: string) => void }

function MenuRail({ category, items, item, direction, entering, leaving, onExit, selectItem, openItem }: RailProps) {
  return (
    <section className={'tv-rail' + (leaving ? ' rail-leave' : entering ? ' rail-enter' : '')} aria-label={category + ' options'}
      inert={leaving} aria-hidden={leaving || undefined} data-direction={direction}
      onAnimationEnd={event => { if (event.target === event.currentTarget) onExit?.() }}
      style={{ viewTransitionName: leaving ? 'none' : 'menu-rail', width: 'calc(' + items.length + ' * (var(--rail-item-width) + var(--rail-gap)) + var(--rail-expanded-extra) - var(--rail-gap))', translate: item > 2 ? 'calc(-' + (item - 2) + ' * (var(--rail-item-width) + var(--rail-gap)))' : undefined }}>
      {items.map((name, index) => (
        <button className={'rail-option' + (item === index ? ' selected' : '')}
          type="button" key={name} aria-label={name} aria-current={item === index ? 'true' : undefined}
          style={{ translate: 'calc(' + index + ' * (var(--rail-item-width) + var(--rail-gap)) + ' + (index > item ? 'var(--rail-expanded-extra)' : '0px') + ') 0' }}
          onPointerEnter={event => { if (event.pointerType === 'mouse') { selectItem(index, undefined, true); event.currentTarget.focus({ preventScroll: true }) } }}
          onFocus={() => selectItem(index)}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); openItem(index, event.key) } }}
          onClick={event => { event.currentTarget.focus({ preventScroll: true }); openItem(index) }}>
          <span className="tile-art"><TileArt name={name} /></span>
          <span className={'rail-label' + (item === index ? ' selected-label' : '')}><span className="rail-label-text">{name}</span></span>
        </button>
      ))}
    </section>
  )
}

export default function Menu({ active, onOpenDetail, onOpenLibrary, motionOn, onToggleMotion, soundOn, onToggleSound }: Props) {
  const { category, direction, departing, finishDeparture, item, activeCategory, items, menuRef, selectCategory, selectItem, openItem, onWheel } = useMenuNavigation(active, onOpenLibrary, onOpenDetail, motionOn)

  return (
    <div className="menu-screen" onWheel={onWheel} ref={menuRef} style={{ '--active-category': category } as CSSProperties}>
      <header className="home-hud">
      <div className="topbar" role="group" aria-label="System preferences">
        <button className="motion-toggle" type="button" aria-pressed={motionOn} onClick={() => { finishDeparture(); onToggleMotion() }}>Motion {motionOn ? 'on' : 'off'}</button>
        <button className="motion-toggle" type="button" aria-pressed={soundOn} onClick={onToggleSound}>Sound {soundOn ? 'on' : 'off'}</button>
      </div>
      <aside className="profile-card" aria-label="Developer profile">
        <span className="profile-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="m5 7 5 5-5 5m7 0h7" /></svg></span>
        <div className="profile-meta"><h1>1xterminal</h1><p>Web &amp; mobile developer</p>
          <a href={contactProfileUrl} target="_blank" rel="noreferrer">GitHub <span aria-hidden="true">↗</span></a>
        </div>
      </aside>
      </header>
      <nav className="categories" aria-label="Portfolio sections">
        {categories.map((name, index) => (
          <button type="button" className={index === category ? 'category active' : 'category'}
            aria-label={name + " section"} aria-current={index === category ? 'page' : undefined}
            style={{ transform: 'translateY(' + (index <= category ? 'calc(' + (index - category) + ' * var(--category-step))' : 'calc(var(--category-gap) + ' + (index - category - 1) + ' * var(--category-step))') + ')' }}
            key={name} onClick={() => selectCategory(index)}>{name}</button>
        ))}
      </nav>
      {departing && motionOn && <MenuRail key={'leaving-' + departing.category} category={categories[departing.category]} items={sections[categories[departing.category]]}
        item={departing.item} direction={departing.direction} leaving onExit={finishDeparture} selectItem={selectItem} openItem={openItem} />}
      <MenuRail key={activeCategory} category={activeCategory} items={items} item={item}
        direction={direction} entering={!!departing && motionOn} onExit={finishDeparture} selectItem={selectItem} openItem={openItem} />
      <p className="menu-hint"><span className="menu-keyboard"><Keycap code="ArrowUp" /><Keycap code="ArrowDown" /> sections · <Keycap code="ArrowLeft" /><Keycap code="ArrowRight" /> items · <Keycap code="Enter" /> to open</span><span className="menu-touch">Tap a section · swipe for more tiles</span></p>
    </div>
  )
}
