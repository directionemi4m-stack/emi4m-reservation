// Petite roue qui tourne, à la couleur du texte qui l'entoure.
export function Roue({ className = "h-5 w-5 border-2" }: { className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 animate-spin rounded-full border-current border-r-transparent ${className}`} />;
}

// Grande roue au milieu de l'écran, pendant qu'une page se charge. Elle n'apparaît que si
// l'attente dure plus de 120 ms (pas de clignotement) et laisse passer les clics.
export function RoueCentrale() {
  return (
    <div role="status" className="attente-differee pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-6 py-5 text-sm font-medium text-brand-accent shadow-lg ring-1 ring-slate-200">
        <Roue className="h-10 w-10 border-4" />
        Chargement…
      </div>
    </div>
  );
}
