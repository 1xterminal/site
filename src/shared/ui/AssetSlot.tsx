import './AssetSlot.css'

type Props = { label: string; caption: string; src: string; portrait?: boolean }

export default function AssetSlot({ label, caption, src, portrait = false }: Props) {
  return <figure className={'asset-slot' + (portrait ? ' asset-portrait' : '')}>
    <img src={src} alt={label} loading="lazy" decoding="async" />
    <figcaption>{caption}</figcaption>
  </figure>
}
