import { Roue } from "@/components/ui/Roue";

// Écran d'attente affiché tout de suite au clic, le temps que la page arrive : le menu reste
// en place, une roue tourne, et l'on voit que l'appli a réagi.
export default function Chargement() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4" aria-busy="true">
      <div role="status" className="attente-differee flex items-center gap-2 text-sm font-medium text-brand-accent">
        <Roue />
        Chargement…
      </div>
      <div className="flex animate-pulse flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="h-6 w-56 rounded bg-slate-200" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-200/70" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm">
            <div className="h-4 w-40 rounded bg-slate-200" />
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-5/6 rounded bg-slate-100" />
            <div className="h-3 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
