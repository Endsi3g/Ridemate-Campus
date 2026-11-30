import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FAFAF9] px-4 py-16 text-[#1C1917]">
      <div className="max-w-md w-full bg-white border border-stone-200 rounded-xl p-8 text-center space-y-4">
        <p className="text-xs font-mono font-semibold text-[#C2410C]">404</p>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Page introuvable
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed">
          La page demandée n’existe pas ou a été déplacée. Retournez vers
          RideMate Campus pour consulter les trajets disponibles.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors"
          >
            Retour à RideMate Campus
          </Link>
        </div>
      </div>
    </main>
  );
}
