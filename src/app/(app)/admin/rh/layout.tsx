import Link from "next/link";

// Suivi du personnel (direction seulement, cf. admin/layout.tsx).
export default function RhLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold text-brand-slate">
          <Link href="/admin/rh" className="hover:underline">
            Suivi du personnel
          </Link>
        </h1>
        <Link href="/admin/rh/registre" className="text-sm text-brand-accent hover:underline">
          Registre du personnel
        </Link>
      </div>
      {children}
    </div>
  );
}
