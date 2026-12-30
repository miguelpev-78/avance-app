export default function Paginacion({
  pagina,
  totalPaginas,
  totalItems,
  porPagina,
  onChange,
}) {
  if (totalPaginas <= 1) return null

  const inicio = (pagina - 1) * porPagina + 1
  const fin = Math.min(pagina * porPagina, totalItems)

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
      <span>
        Mostrando <strong>{inicio}–{fin}</strong> de <strong>{totalItems}</strong>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(pagina - 1)}
          disabled={pagina <= 1}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition"
        >
          Anterior
        </button>
        <span className="font-medium text-slate-700">
          Página {pagina} de {totalPaginas}
        </span>
        <button
          type="button"
          onClick={() => onChange(pagina + 1)}
          disabled={pagina >= totalPaginas}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition"
        >
          Siguiente
        </button>
      </div>
    </div>
  )
}