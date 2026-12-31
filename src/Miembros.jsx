import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  Users,
  Plus,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw,
} from 'lucide-react'

const FORM_INICIAL = {
  nombre_completo: '',
  telefono: '',
  correo: '',
  iglesia_id: '',
  activo: true,
}

const TAMANO_PAGINA = 10

export default function Miembros({
  iglesiaId: iglesiaIdUsuario,
  rol,
  soloLectura = false,
}) {
  const esSuperAdmin = rol === 'super_admin'

  const [miembros, setMiembros] = useState([])
  const [iglesias, setIglesias] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  // Filtros de tabla
  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'activos' | 'inactivos'
  const [iglesiaFiltro, setIglesiaFiltro] = useState(
    esSuperAdmin ? '' : iglesiaIdUsuario || ''
  )

  // Paginación
  const [paginaActual, setPaginaActual] = useState(1)

  // Combobox de iglesia para filtro de tabla (super_admin)
  const [busquedaIglesiaFiltro, setBusquedaIglesiaFiltro] = useState('')
  const [dropdownFiltroAbierto, setDropdownFiltroAbierto] = useState(false)
  const filtroIglesiaRef = useRef(null)

  // Modal nuevo miembro
  const [modalAbierto, setModalAbierto] = useState(false)
  const [form, setForm] = useState(FORM_INICIAL)
  const [guardando, setGuardando] = useState(false)

  // Combobox buscable de iglesia dentro del modal
  const [busquedaIglesiaModal, setBusquedaIglesiaModal] = useState('')
  const [dropdownModalAbierto, setDropdownModalAbierto] = useState(false)
  const modalIglesiaRef = useRef(null)

  useEffect(() => {
    if (!esSuperAdmin) {
      setIglesiaFiltro(iglesiaIdUsuario || '')
    }
  }, [esSuperAdmin, iglesiaIdUsuario])

  useEffect(() => {
    const onClickFuera = (e) => {
      if (
        filtroIglesiaRef.current &&
        !filtroIglesiaRef.current.contains(e.target)
      ) {
        setDropdownFiltroAbierto(false)
      }
      if (
        modalIglesiaRef.current &&
        !modalIglesiaRef.current.contains(e.target)
      ) {
        setDropdownModalAbierto(false)
      }
    }
    document.addEventListener('mousedown', onClickFuera)
    return () => document.removeEventListener('mousedown', onClickFuera)
  }, [])

  const cargarCatalogos = async () => {
    const { data } = await supabase
      .from('iglesias')
      .select('id, nombre')
      .order('nombre', { ascending: true })
    setIglesias(data || [])
  }

  const cargarMiembros = async () => {
    setLoading(true)
    setErrorMsg('')

    let query = supabase
      .from('miembros')
      .select(
        'id, iglesia_id, nombre_completo, telefono, correo, activo, iglesia:iglesias!miembros_iglesia_id_fkey(id, nombre)'
      )
      .order('nombre_completo', { ascending: true })

    if (!esSuperAdmin && iglesiaIdUsuario) {
      query = query.eq('iglesia_id', iglesiaIdUsuario)
    } else if (esSuperAdmin && iglesiaFiltro) {
      query = query.eq('iglesia_id', iglesiaFiltro)
    }

    const { data, error } = await query
    if (error) {
      setErrorMsg('Error al cargar miembros: ' + error.message)
      setMiembros([])
    } else {
      setMiembros(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarCatalogos()
  }, [])

  useEffect(() => {
    setPaginaActual(1)
    cargarMiembros()
  }, [esSuperAdmin, iglesiaFiltro, iglesiaIdUsuario])

  const mapaIglesias = useMemo(
    () => new Map(iglesias.map((ig) => [ig.id, ig])),
    [iglesias]
  )

  const iglesiaFiltroObj = useMemo(
    () => mapaIglesias.get(iglesiaFiltro) || null,
    [mapaIglesias, iglesiaFiltro]
  )

  const iglesiaModalObj = useMemo(
    () => mapaIglesias.get(form.iglesia_id) || null,
    [mapaIglesias, form.iglesia_id]
  )

  const iglesiasFiltroLista = useMemo(() => {
    const q = busquedaIglesiaFiltro.trim().toLowerCase()
    if (!q) return iglesias
    return iglesias.filter((ig) =>
      (ig.nombre || '').toLowerCase().includes(q)
    )
  }, [iglesias, busquedaIglesiaFiltro])

  const iglesiasModalLista = useMemo(() => {
    const q = busquedaIglesiaModal.trim().toLowerCase()
    if (!q) return iglesias
    return iglesias.filter((ig) =>
      (ig.nombre || '').toLowerCase().includes(q)
    )
  }, [iglesias, busquedaIglesiaModal])

  const miembrosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return miembros.filter((m) => {
      if (filtroEstado === 'activos' && m.activo === false) return false
      if (filtroEstado === 'inactivos' && m.activo !== false) return false
      if (!q) return true
      const nombreIglesia =
        m.iglesia?.nombre || mapaIglesias.get(m.iglesia_id)?.nombre || ''
      return [m.nombre_completo, m.telefono, m.correo, nombreIglesia]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [miembros, busqueda, filtroEstado, mapaIglesias])

  const totalPaginas = Math.max(
    1,
    Math.ceil(miembrosFiltrados.length / TAMANO_PAGINA)
  )

  useEffect(() => {
    if (paginaActual > totalPaginas) {
      setPaginaActual(totalPaginas)
    }
  }, [paginaActual, totalPaginas])

  const miembrosPaginados = useMemo(() => {
    const inicio = (paginaActual - 1) * TAMANO_PAGINA
    return miembrosFiltrados.slice(inicio, inicio + TAMANO_PAGINA)
  }, [miembrosFiltrados, paginaActual])

  const paginasVisibles = useMemo(() => {
    if (totalPaginas <= 7) {
      return Array.from({ length: totalPaginas }, (_, i) => i + 1)
    }
    const paginas = new Set([
      1,
      totalPaginas,
      paginaActual - 1,
      paginaActual,
      paginaActual + 1,
    ])
    return Array.from(paginas)
      .filter((p) => p >= 1 && p <= totalPaginas)
      .sort((a, b) => a - b)
  }, [totalPaginas, paginaActual])

  const abrirNuevo = () => {
    setErrorMsg('')
    const iglesiaDefecto = esSuperAdmin
      ? iglesiaFiltro || ''
      : iglesiaIdUsuario || ''
    const igObj = mapaIglesias.get(iglesiaDefecto)
    setForm({
      ...FORM_INICIAL,
      iglesia_id: iglesiaDefecto,
    })
    setBusquedaIglesiaModal(igObj?.nombre || '')
    setDropdownModalAbierto(false)
    setModalAbierto(true)
  }

  const guardarMiembro = async (e) => {
    e.preventDefault()
    if (!form.nombre_completo.trim()) {
      setErrorMsg('El nombre completo es obligatorio.')
      return
    }
    const iglesiaFinal = esSuperAdmin ? form.iglesia_id : iglesiaIdUsuario
    if (!iglesiaFinal) {
      setErrorMsg('Selecciona una iglesia.')
      return
    }

    setGuardando(true)
    setErrorMsg('')

    const { error } = await supabase.from('miembros').insert([
      {
        nombre_completo: form.nombre_completo.trim(),
        telefono: form.telefono.trim() || null,
        correo: form.correo.trim() || null,
        iglesia_id: iglesiaFinal,
        activo: Boolean(form.activo),
      },
    ])

    setGuardando(false)
    if (error) {
      setErrorMsg('Error al guardar miembro: ' + error.message)
      return
    }

    setModalAbierto(false)
    await cargarMiembros()
  }

  const limpiarFiltros = () => {
    setBusqueda('')
    setFiltroEstado('todos')
    setPaginaActual(1)
    if (esSuperAdmin) {
      setIglesiaFiltro('')
      setBusquedaIglesiaFiltro('')
    }
  }

  const hayFiltros =
    busqueda.trim() !== '' ||
    filtroEstado !== 'todos' ||
    (esSuperAdmin && iglesiaFiltro !== '')

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Users className="text-indigo-600" size={26} />
            Miembros
          </h1>
          <p className="text-sm text-slate-500">
            {miembrosFiltrados.length}{' '}
            {miembrosFiltrados.length === 1 ? 'miembro' : 'miembros'}
          </p>
        </div>

        {!soloLectura && (
          <button
            type="button"
            onClick={abrirNuevo}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium"
          >
            <Plus size={18} />
            Nuevo Miembro
          </button>
        )}
      </div>

      {/* Barra de filtros */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value)
              setPaginaActual(1)
            }}
            placeholder="Buscar miembro..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Filtro por iglesia (solo super_admin) */}
        {esSuperAdmin && (
          <div ref={filtroIglesiaRef} className="relative w-64">
            <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500">
              <input
                type="text"
                value={
                  dropdownFiltroAbierto
                    ? busquedaIglesiaFiltro
                    : iglesiaFiltroObj?.nombre || ''
                }
                placeholder="Todas las iglesias..."
                onFocus={() => {
                  setBusquedaIglesiaFiltro('')
                  setDropdownFiltroAbierto(true)
                }}
                onChange={(e) => {
                  setBusquedaIglesiaFiltro(e.target.value)
                  setDropdownFiltroAbierto(true)
                }}
                className="w-full px-3 py-2 text-sm text-slate-800 focus:outline-none"
              />
              {iglesiaFiltro && (
                <button
                  type="button"
                  onClick={() => {
                    setIglesiaFiltro('')
                    setBusquedaIglesiaFiltro('')
                  }}
                  className="px-2 text-slate-400 hover:text-slate-700"
                  title="Limpiar iglesia"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setDropdownFiltroAbierto((prev) => !prev)}
                className="px-2 py-2 text-slate-500 hover:bg-slate-50 border-l border-slate-200"
              >
                <ChevronDown size={15} />
              </button>
            </div>

            {dropdownFiltroAbierto && (
              <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIglesiaFiltro('')
                    setBusquedaIglesiaFiltro('')
                    setDropdownFiltroAbierto(false)
                  }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 ${
                    iglesiaFiltro === ''
                      ? 'bg-indigo-50 font-semibold text-indigo-700'
                      : 'text-slate-700'
                  }`}
                >
                  Todas las iglesias
                </button>
                {iglesiasFiltroLista.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-400">
                    Sin coincidencias
                  </div>
                ) : (
                  iglesiasFiltroLista.map((ig) => (
                    <button
                      key={ig.id}
                      type="button"
                      onClick={() => {
                        setIglesiaFiltro(ig.id)
                        setBusquedaIglesiaFiltro(ig.nombre)
                        setDropdownFiltroAbierto(false)
                      }}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 ${
                        iglesiaFiltro === ig.id
                          ? 'bg-indigo-50 font-semibold text-indigo-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {ig.nombre}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Filtro por estado */}
        <select
          value={filtroEstado}
          onChange={(e) => {
            setFiltroEstado(e.target.value)
            setPaginaActual(1)
          }}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="todos">Todos los estados</option>
          <option value="activos">Activos</option>
          <option value="inactivos">Inactivos</option>
        </select>

        {hayFiltros && (
          <button
            type="button"
            onClick={limpiarFiltros}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg"
          >
            <RotateCcw size={14} />
            Limpiar
          </button>
        )}
      </div>

      {errorMsg && !modalAbierto && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Tabla */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Nombre</th>
                {esSuperAdmin && <th className="py-3 px-4">Iglesia</th>}
                <th className="py-3 px-4">Teléfono</th>
                <th className="py-3 px-4">Correo</th>
                <th className="py-3 px-4">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td
                    colSpan={esSuperAdmin ? 5 : 4}
                    className="py-8 text-center text-slate-400"
                  >
                    Cargando miembros...
                  </td>
                </tr>
              ) : miembrosPaginados.length === 0 ? (
                <tr>
                  <td
                    colSpan={esSuperAdmin ? 5 : 4}
                    className="py-8 text-center text-slate-400"
                  >
                    No se encontraron miembros.
                  </td>
                </tr>
              ) : (
                miembrosPaginados.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {m.nombre_completo}
                    </td>
                    {esSuperAdmin && (
                      <td className="py-3 px-4 text-slate-600">
                        {m.iglesia?.nombre ||
                          mapaIglesias.get(m.iglesia_id)?.nombre ||
                          '—'}
                      </td>
                    )}
                    <td className="py-3 px-4 text-slate-600">
                      {m.telefono || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {m.correo || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          m.activo !== false
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {m.activo !== false ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación estilo captura */}
        {totalPaginas > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={paginaActual <= 1}
              onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-500 hover:bg-slate-50 disabled:text-slate-300 disabled:pointer-events-none transition"
            >
              <ChevronLeft size={15} />
              Anterior
            </button>

            {paginasVisibles.map((num, idx) => {
              const prev = paginasVisibles[idx - 1]
              const mostrarPuntos = prev && num - prev > 1
              return (
                <span key={num} className="inline-flex items-center gap-1.5">
                  {mostrarPuntos && (
                    <span className="px-1.5 text-sm text-slate-400">…</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setPaginaActual(num)}
                    className={`min-w-[36px] h-9 px-2.5 rounded-lg border text-sm font-medium transition ${
                      paginaActual === num
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {num}
                  </button>
                </span>
              )
            })}

            <button
              type="button"
              disabled={paginaActual >= totalPaginas}
              onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:text-slate-300 disabled:pointer-events-none transition"
            >
              Siguiente
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>

      {/* Modal Nuevo Miembro */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={guardarMiembro}
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">Nuevo Miembro</h2>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                value={form.nombre_completo}
                onChange={(e) =>
                  setForm({ ...form, nombre_completo: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Dropdown buscable de iglesia en el modal */}
            {esSuperAdmin && (
              <div ref={modalIglesiaRef} className="relative">
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Iglesia *
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500">
                  <Search size={15} className="ml-3 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={
                      dropdownModalAbierto
                        ? busquedaIglesiaModal
                        : iglesiaModalObj?.nombre || busquedaIglesiaModal
                    }
                    placeholder="Buscar y seleccionar iglesia..."
                    onFocus={() => {
                      setBusquedaIglesiaModal('')
                      setDropdownModalAbierto(true)
                    }}
                    onChange={(e) => {
                      setBusquedaIglesiaModal(e.target.value)
                      setDropdownModalAbierto(true)
                    }}
                    className="w-full px-2.5 py-2 text-sm text-slate-800 focus:outline-none"
                  />
                  {form.iglesia_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, iglesia_id: '' }))
                        setBusquedaIglesiaModal('')
                      }}
                      className="px-2 text-slate-400 hover:text-slate-700"
                      title="Limpiar iglesia"
                    >
                      <X size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDropdownModalAbierto((prev) => !prev)}
                    className="px-2.5 py-2 text-slate-500 hover:bg-slate-50 border-l border-slate-200"
                  >
                    <ChevronDown size={15} />
                  </button>
                </div>

                {dropdownModalAbierto && (
                  <div className="absolute left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1">
                    {iglesiasModalLista.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-slate-400">
                        Sin coincidencias
                      </div>
                    ) : (
                      iglesiasModalLista.map((ig) => (
                        <button
                          key={ig.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setForm((prev) => ({ ...prev, iglesia_id: ig.id }))
                            setBusquedaIglesiaModal(ig.nombre)
                            setDropdownModalAbierto(false)
                          }}
                          className={`w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 ${
                            form.iglesia_id === ig.id
                              ? 'bg-indigo-50 font-semibold text-indigo-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {ig.nombre}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Teléfono
                </label>
                <input
                  type="text"
                  value={form.telefono}
                  onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Correo
                </label>
                <input
                  type="email"
                  value={form.correo}
                  onChange={(e) => setForm({ ...form, correo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Estado
              </label>
              <select
                value={form.activo ? 'true' : 'false'}
                onChange={(e) =>
                  setForm({ ...form, activo: e.target.value === 'true' })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}