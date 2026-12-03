export default function BackControl({ onBack, label = 'Back' }: { onBack: () => void; label?: string }) {
  return <button className="back-control" type="button" onClick={onBack} aria-label={label}>
    <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 6 6 16l10 10M7 16h20" /></svg>
  </button>
}
