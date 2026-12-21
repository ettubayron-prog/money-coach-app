// A check mark that draws itself when something is saved.
export function SuccessCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0 text-positive" aria-hidden>
      <path d="M4 12.5l5 5L20 6.5" pathLength={1} className="animate-draw [stroke-dasharray:1]" />
    </svg>
  );
}
