import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { validarEmail, validarTelefono, limpiarTelefonoInput } from './validaciones'
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  X,
  Search,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react'

export default function Miembros({ user }) {
  const rol = user?.app_metadata?.rol || 'admin'
  const esSuperAdmin = rol === 'super_admin'
  const miIglesiaId = user?.app_metadata?.iglesia_id || null

  const [miembros, setMiembros] = useState([])
  const [iglesias, setIglesias] = useState([])
  const [clases, setClases] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Filtros por columna: clase, iglesia (super_admin) y estado
  const [filtroClase, setFiltroClase] = useState('')
  const [filtroIglesia, setFiltroIglesia] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'activos' | 'inactivos'

  // Paginación (misma estructura de Iglesias)
  const [paginaActual, setPaginaActual] = useState(1)
  const [tamanoPagina, setTamanoPagina] = useState(10)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [form, setForm] = useState({
    nombre_completo: '',
    genero: '',
    fecha_nacimiento: '',
    telefono: '',
    email: '',
    activo: true,
    iglesia_id: esSuperAdmin ? '' : miIglesiaId || '',
    clase_id: '',
  })

  // Combobox buscable de iglesia dentro del modal
  const [busquedaIglesiaModal, setBusquedaIglesiaModal] = useState('')
  const [dropdownIglesiaModalAbierto, setDropdownIglesiaModalAbierto] = useState(false)
  const iglesiaModalRef = useRef(null)

  useEffect(() => {
    const cerrarAlClickFuera = (e) => {
      if (iglesiaModalRef.current && !iglesiaModalRef.current.contains(e.target)) {
        setDropdownIglesiaModalAbierto(false)
      }
    }
    document.addEventListener('mousedown', cerrarAlClickFuera)
    return () => document.removeEventListener('mousedown', cerrarAlClickFuera)
  }, [])

  const cargarIglesias = async () => {
    if (!esSuperAdmin) return
    const { data } = await supabase
      .from('iglesias')
      .select('id, nombre')
      .order('nombre', { ascending: true })
    setIglesias(data || [])
  }

  const cargarClases = async (iglesiaIdFiltro) => {
    if (!iglesiaIdFiltro) {
      setClases([])
      return
    }
    const { data } = await supabase
      .from('clases')
      .select('id, nombre, edad_min, edad_max')
      .eq('iglesia_id', iglesiaIdFiltro)
      .eq('activo', true)
      .order('edad_min', { ascending: true, nullsFirst: false })
      .order('nombre', { ascending: true })
    setClases(data || [])
  }

  const cargarMiembros = async () => {
    setLoading(true)
    setErrorMsg('')
    let query = supabase
      .from('miembros')
      .select('*, iglesias!miembros_iglesia_id_fkey(id, nombre), clases(id, nombre), ministerio_miembros(ministerios(nombre))')
      .order('nombre_completo', { ascending: true })

    if (busqueda.trim() !== '') {
      query = query.ilike('nombre_completo', `%${busqueda.trim()}%`)
    }

    const { data, error } = await query
    if (error) {
      setErrorMsg('Error al cargar miembros: ' + error.message)
    } else {
      setMiembros(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarIglesias()
  }, [esSuperAdmin])

  useEffect(() => {
    setPaginaActual(1)
    const timer = setTimeout(cargarMiembros, 300)
    return () => clearTimeout(timer)
  }, [busqueda])

  // Recarga las clases disponibles cuando cambia la iglesia seleccionada en el formulario
  useEffect(() => {
    if (!modalAbierto) return
    const idIglesia = esSuperAdmin ? form.iglesia_id : (miIglesiaId || form.iglesia_id)
    cargarClases(idIglesia)
  }, [form.iglesia_id, modalAbierto, esSuperAdmin, miIglesiaId])

  const opcionesClase = useMemo(() => {
    const base = esSuperAdmin && filtroIglesia
      ? miembros.filter((m) => String(m.iglesia_id) === String(filtroIglesia))
      : miembros
    const mapa = new Map()
    base.forEach((m) => {
      if (m.clase_id && m.clases?.nombre) {
        mapa.set(String(m.clase_id), m.clases.nombre)
      }
    })
    return Array.from(mapa.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [miembros, esSuperAdmin, filtroIglesia])

  const opcionesIglesia = useMemo(() => {
    const mapa = new Map()
    iglesias.forEach((ig) => mapa.set(String(ig.id), ig.nombre))
    miembros.forEach((m) => {
      if (m.iglesia_id && m.iglesias?.nombre) {
        mapa.set(String(m.iglesia_id), m.iglesias.nombre)
      }
    })
    return Array.from(mapa.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [iglesias, miembros])

  const iglesiasModalFiltradas = useMemo(() => {
    const q = busquedaIglesiaModal.trim().toLowerCase()
    if (!q) return iglesias
    return iglesias.filter((ig) => (ig.nombre || '').toLowerCase().includes(q))
  }, [iglesias, busquedaIglesiaModal])

  const miembrosFiltrados = useMemo(() => {
    return miembros.filter((m) => {
      if (esSuperAdmin && filtroIglesia && String(m.iglesia_id) !== String(filtroIglesia)) {
        return false
      }
      if (filtroClase && String(m.clase_id || '') !== String(filtroClase)) {
        return false
      }
      if (filtroEstado === 'activos' && !m.activo) return false
      if (filtroEstado === 'inactivos' && m.activo) return false
      return true
    })
  }, [miembros, esSuperAdmin, filtroIglesia, filtroClase, filtroEstado])

  const totalRegistros = miembrosFiltrados.length
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / tamanoPagina))

  useEffect(() => {
    if (paginaActual > totalPaginas) {
      setPaginaActual(totalPaginas)
    }
  }, [paginaActual, totalPaginas])

  const indiceInicio = (paginaActual - 1) * tamanoPagina
  const indiceFin = Math.min(indiceInicio + tamanoPagina, totalRegistros)

  const miembrosPaginados = useMemo(
    () => miembrosFiltrados.slice(indiceInicio, indiceFin),
    [miembrosFiltrados, indiceInicio, indiceFin]
  )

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

  const hayFiltrosActivos =
    filtroClase !== '' ||
    (esSuperAdmin && filtroIglesia !== '') ||
    filtroEstado !== 'todos'

  const limpiarFiltros = () => {
    setFiltroClase('')
    setFiltroIglesia('')
    setFiltroEstado('todos')
    setPaginaActual(1)
  }

  const abrirNuevo = () => {
    setErrorMsg('')
    setEditandoId(null)
    setForm({
      nombre_completo: '',
      genero: '',
      fecha_nacimiento: '',
      telefono: '',
      email: '',
      activo: true,
      iglesia_id: esSuperAdmin ? (iglesias[0]?.id || '') : miIglesiaId || '',
      clase_id: '',
    })
    setBusquedaIglesiaModal('')
    setDropdownIglesiaModalAbierto(false)
    setModalAbierto(true)
  }

  const abrirEditar = (m) => {
    setErrorMsg('')
    setEditandoId(m.id)
    setForm({
      nombre_completo: m.nombre_completo || '',
      genero: m.genero || '',
      fecha_nacimiento: m.fecha_nacimiento || '',
      telefono: m.telefono || '',
      email: m.email || '',
      activo: m.activo ?? true,
      iglesia_id: m.iglesia_id || '',
      clase_id: m.clase_id || '',
    })
    setBusquedaIglesiaModal('')
    setDropdownIglesiaModalAbierto(false)
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    setModalAbierto(false)
    setDropdownIglesiaModalAbierto(false)
    setErrorMsg('')
  }

  const guardarMiembro = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    const checkCorreo = validarEmail(form.email)
    if (!checkCorreo.valido) {
      setErrorMsg(checkCorreo.mensaje)
      return
    }
    const checkTel = validarTelefono(form.telefono)
    if (!checkTel.valido) {
      setErrorMsg(checkTel.mensaje)
      return
    }

    const iglesiaFinal = esSuperAdmin ? form.iglesia_id : (miIglesiaId || form.iglesia_id)
    if (!iglesiaFinal) {
      setErrorMsg('Debes seleccionar una iglesia.')
      return
    }

    setGuardando(true)
    const payload = {
      nombre_completo: form.nombre_completo.trim(),
      genero: form.genero || null,
      fecha_nacimiento: form.fecha_nacimiento || null,
      telefono: form.telefono.trim() || null,
      email: form.email.trim() || null,
      activo: form.activo,
      iglesia_id: iglesiaFinal,
      clase_id: form.clase_id || null,
    }

    let error
    if (editandoId) {
      const res = await supabase.from('miembros').update(payload).eq('id', editandoId)
      error = res.error
    } else {
      const res = await supabase.from('miembros').insert([payload])
      error = res.error
    }

    setGuardando(false)
    if (error) {
      setErrorMsg('Error al guardar: ' + error.message)
    } else {
      setModalAbierto(false)
      cargarMiembros()
    }
  }

  const eliminarMiembro = async (id, nombre) => {
    if (!window.confirm(`¿Seguro que deseas eliminar a "${nombre}"?`)) return
    const { error } = await supabase.from('miembros').delete().eq('id', id)
    if (error) {
      setErrorMsg('Error al eliminar: ' + error.message)
    } else {
      cargarMiembros()
    }
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Users className="text-indigo-600" size={26} />
            Miembros
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {totalRegistros} {totalRegistros === 1 ? 'miembro registrado' : 'miembros registrados'}
            {hayFiltrosActivos && ` (de ${miembros.length} totales)`}
          </p>
        </div>

        <button
          onClick={abrirNuevo}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition shadow-sm"
        >
          <Plus size={18} />
          Nuevo Miembro
        </button>
      </div>

      {/* Buscador y filtros por columna alineados en una fila (igual que Iglesias) */}
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            size={18}
          />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar miembro por nombre..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <select
          value={filtroClase}
          onChange={(e) => {
            setFiltroClase(e.target.value)
            setPaginaActual(1)
          }}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todas las clases</option>
          {opcionesClase.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>

        {esSuperAdmin && (
          <select
            value={filtroIglesia}
            onChange={(e) => {
              setFiltroIglesia(e.target.value)
              setFiltroClase('')
              setPaginaActual(1)
            }}
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Todas las iglesias</option>
            {opcionesIglesia.map((ig) => (
              <option key={ig.id} value={ig.id}>
                {ig.nombre}
              </option>
            ))}
          </select>
        )}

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

        {hayFiltrosActivos && (
          <button
            type="button"
            onClick={limpiarFiltros}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition"
          >
            <RotateCcw size={14} />
            Limpiar
          </button>
        )}

        <div className="ml-auto flex items-center gap-2 text-sm text-slate-600">
          <span>Mostrar:</span>
          <select
            value={tamanoPagina}
            onChange={(e) => {
              setTamanoPagina(Number(e.target.value))
              setPaginaActual(1)
            }}
            className="px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-sm"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {errorMsg && !modalAbierto && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-sm">Cargando miembros...</div>
        ) : miembrosFiltrados.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">Aún no hay miembros registrados.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Nombre</th>
                    <th className="py-3 px-4">Género</th>
                    <th className="py-3 px-4">Clase</th>
                    {esSuperAdmin && <th className="py-3 px-4">Iglesia</th>}
                    <th className="py-3 px-4">Teléfono</th>
                    <th className="py-3 px-4">Correo</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {miembrosPaginados.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-medium text-slate-800">
                        <div className="flex items-center gap-1.5">
                          <span>{m.nombre_completo}</span>
                          {m.ministerio_miembros && m.ministerio_miembros.length > 0 && (
                            <span
                              title={`Sirve en: ${m.ministerio_miembros.map((mm) => mm.ministerios?.nombre).filter(Boolean).join(', ')}`}
                              className="inline-flex items-center text-emerald-600"
                            >
                              <CheckCircle2 size={15} />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {m.genero === 'M' ? 'Hombre' : m.genero === 'F' ? 'Mujer' : '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {m.clases?.nombre || <span className="text-slate-400 italic">Sin asignar</span>}
                      </td>
                      {esSuperAdmin && (
                        <td className="py-3 px-4 text-slate-600">{m.iglesias?.nombre || '-'}</td>
                      )}
                      <td className="py-3 px-4 text-slate-600">{m.telefono || '-'}</td>
                      <td className="py-3 px-4 text-slate-600">{m.email || '-'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            m.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {m.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => abrirEditar(m)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            onClick={() => eliminarMiembro(m.id, m.nombre_completo)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-slate-600">
              <div>
                {totalRegistros === 0 ? (
                  'Mostrando 0 resultados'
                ) : (
                  <>
                    Mostrando{' '}
                    <span className="font-semibold text-slate-900">
                      {indiceInicio + 1}–{indiceFin}
                    </span>{' '}
                    de{' '}
                    <span className="font-semibold text-slate-900">
                      {totalRegistros}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={paginaActual <= 1}
                  onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <ChevronLeft size={16} />
                  Anterior
                </button>

                {paginasVisibles.map((num, idx) => {
                  const prev = paginasVisibles[idx - 1]
                  const mostrarPuntos = prev && num - prev > 1
                  return (
                    <span key={num} className="inline-flex items-center gap-1">
                      {mostrarPuntos && <span className="px-2 text-slate-400">…</span>}
                      <button
                        type="button"
                        onClick={() => setPaginaActual(num)}
                        className={`min-w-[36px] px-2.5 py-1.5 rounded-lg border text-sm font-medium transition ${
                          paginaActual === num
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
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
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none"
                >
                  Siguiente
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">
                {editandoId ? 'Editar Miembro' : 'Nuevo Miembro'}
              </h2>
              <button onClick={cerrarModal} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarMiembro} className="p-6 space-y-4">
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
                  onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Ej. Juan Pérez"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Género</label>
                  <select
                    value={form.genero}
                    onChange={(e) => setForm({ ...form, genero: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Sin especificar</option>
                    <option value="M">Hombre</option>
                    <option value="F">Mujer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Fecha de nacimiento
                  </label>
                  <input
                    type="date"
                    value={form.fecha_nacimiento}
                    onChange={(e) => setForm({ ...form, fecha_nacimiento: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {esSuperAdmin && (
                <div ref={iglesiaModalRef} className="relative">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Iglesia *
                  </label>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-indigo-500">
                    <input
                      type="text"
                      value={
                        dropdownIglesiaModalAbierto
                          ? busquedaIglesiaModal
                          : iglesias.find((ig) => ig.id === form.iglesia_id)?.nombre || ''
                      }
                      placeholder="Buscar iglesia..."
                      onFocus={() => {
                        setBusquedaIglesiaModal('')
                        setDropdownIglesiaModalAbierto(true)
                      }}
                      onChange={(e) => {
                        setBusquedaIglesiaModal(e.target.value)
                        setDropdownIglesiaModalAbierto(true)
                      }}
                      className="w-full px-3 py-2 text-sm text-slate-800 focus:outline-none"
                    />
                    {form.iglesia_id && (
                      <button
                        type="button"
                        title="Limpiar iglesia"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, iglesia_id: '', clase_id: '' }))
                          setBusquedaIglesiaModal('')
                        }}
                        className="px-2 text-slate-400 hover:text-slate-700"
                      >
                        <X size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDropdownIglesiaModalAbierto((prev) => !prev)}
                      className="px-2.5 py-2 text-slate-500 hover:bg-slate-50 border-l border-slate-200 text-xs"
                    >
                      ▾
                    </button>
                  </div>

                  <input
                    type="text"
                    required
                    value={form.iglesia_id}
                    onChange={() => {}}
                    className="sr-only"
                    tabIndex={-1}
                  />

                  {dropdownIglesiaModalAbierto && (
                    <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1">
                      {iglesiasModalFiltradas.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-400">
                          Sin coincidencias
                        </div>
                      ) : (
                        iglesiasModalFiltradas.map((ig) => (
                          <button
                            key={ig.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setForm((prev) => ({
                                ...prev,
                                iglesia_id: ig.id,
                                clase_id: '',
                              }))
                              setBusquedaIglesiaModal(ig.nombre)
                              setDropdownIglesiaModalAbierto(false)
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

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Clase</label>
                <select
                  value={form.clase_id}
                  onChange={(e) => setForm({ ...form, clase_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Sin asignar</option>
                  {clases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                      {c.edad_min !== null || c.edad_max !== null
                        ? ` (${c.edad_min ?? 0}-${c.edad_max ?? '+'} años)`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    value={form.telefono}
                    onChange={(e) =>
                      setForm({ ...form, telefono: limpiarTelefonoInput(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Ej. 8888-8888"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Estado</label>
                  <select
                    value={form.activo ? 'true' : 'false'}
                    onChange={(e) => setForm({ ...form, activo: e.target.value === 'true' })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="true">Activo</option>
                    <option value="false">Inactivo</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="ejemplo@correo.com"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={cerrarModal}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
                >
                  {guardando ? 'Guardando...' : editandoId ? 'Actualizar' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}