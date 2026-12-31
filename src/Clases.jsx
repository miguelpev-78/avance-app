import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react'

const calcularInvitadosSesion = (s) =>
  Number(s.invitados_varones || 0) + Number(s.invitados_mujeres || 0)

const obtenerNombreMaestro = (m) => {
  if (!m) return ''
  return (
    m.nombre_completo ||
    m.full_name ||
    m.nombre ||
    [m.nombres, m.apellidos].filter(Boolean).join(' ').trim() ||
    ''
  )
}

export default function Clases({ user }) {
  const rol = user?.app_metadata?.rol || 'admin'
  const esSuperAdmin = rol === 'super_admin'
  const miIglesiaId = user?.app_metadata?.iglesia_id || null
  const anioActual = new Date().getFullYear()

  const [clases, setClases] = useState([])
  const [iglesias, setIglesias] = useState([])
  const [maestros, setMaestros] = useState([])
  const [miembrosClase, setMiembrosClase] = useState([])
  const [sesionesClase, setSesionesClase] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Filtros alineados con búsqueda: iglesia (super_admin) y estado
  const [filtroIglesia, setFiltroIglesia] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'activas' | 'inactivas'

  // Paginación (misma estructura de Iglesias y Miembros)
  const [paginaActual, setPaginaActual] = useState(1)
  const [tamanoPagina, setTamanoPagina] = useState(10)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [form, setForm] = useState({
    nombre: '',
    edad_min: '',
    edad_max: '',
    activo: true,
    iglesia_id: esSuperAdmin ? '' : miIglesiaId || '',
    maestro_id: '',
  })

  const cargarIglesias = async () => {
    if (!esSuperAdmin) return
    const { data } = await supabase
      .from('iglesias')
      .select('id, nombre')
      .order('nombre', { ascending: true })
    setIglesias(data || [])
  }

  const cargarMaestros = async (idIglesia) => {
    if (!idIglesia) {
      setMaestros([])
      return
    }

    const [{ data, error }, { data: miembrosData, error: errorMiembros }] = await Promise.all([
      supabase.rpc('obtener_maestros_iglesia', { p_iglesia_id: idIglesia }),
      supabase
        .from('miembros')
        .select('nombre_completo, email')
        .eq('iglesia_id', idIglesia),
    ])

    if (error) return

    const nombrePorCorreo = new Map()
    if (!errorMiembros) {
      for (const mb of miembrosData || []) {
        const correo = String(mb.email || '').trim().toLowerCase()
        if (correo && mb.nombre_completo) {
          nombrePorCorreo.set(correo, mb.nombre_completo)
        }
      }
    }

    const enriquecidos = (data || []).map((m) => {
      const correo = String(m.email || '').trim().toLowerCase()
      return {
        ...m,
        iglesia_id: m.iglesia_id || idIglesia,
        nombre_completo:
          m.nombre_completo ||
          m.full_name ||
          m.nombre ||
          nombrePorCorreo.get(correo) ||
          '',
      }
    })

    setMaestros((prev) => {
      const mapa = new Map(prev.map((m) => [m.id, m]))
      for (const m of enriquecidos) mapa.set(m.id, m)
      return Array.from(mapa.values())
    })
  }

  const cargarDesgloseClases = async (listaClases) => {
    const idsClases = (listaClases || []).map((c) => c.id)
    if (idsClases.length === 0) {
      setMiembrosClase([])
      setSesionesClase([])
      return
    }

    const inicioAnio = `${anioActual}-01-01`
    const finAnio = `${anioActual}-12-31`

    const [resMiembros, resSesiones] = await Promise.all([
      supabase.from('miembros').select('id, clase_id, activo').in('clase_id', idsClases),
      supabase
        .from('sesiones_lista')
        .select('id, clase_id, fecha, invitados_varones, invitados_mujeres')
        .in('clase_id', idsClases)
        .gte('fecha', inicioAnio)
        .lte('fecha', finAnio),
    ])

    if (!resMiembros.error) setMiembrosClase(resMiembros.data || [])
    if (!resSesiones.error) setSesionesClase(resSesiones.data || [])
  }

  const cargarClases = async () => {
    setLoading(true)
    setErrorMsg('')
    let query = supabase
      .from('clases')
      .select('*, iglesias(id, nombre)')
      .order('edad_min', { ascending: true, nullsFirst: false })
      .order('nombre', { ascending: true })

    if (!esSuperAdmin && miIglesiaId) {
      query = query.eq('iglesia_id', miIglesiaId)
    }

    if (busqueda.trim() !== '') {
      query = query.ilike('nombre', `%${busqueda.trim()}%`)
    }

    const { data, error } = await query
    if (error) {
      setErrorMsg('Error al cargar clases: ' + error.message)
      setClases([])
      setMiembrosClase([])
      setSesionesClase([])
    } else {
      const lista = data || []
      setClases(lista)
      await cargarDesgloseClases(lista)

      const iglesiasUnicas = [...new Set(lista.map((c) => c.iglesia_id).filter(Boolean))]
      await Promise.all(iglesiasUnicas.map((idIg) => cargarMaestros(idIg)))
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarIglesias()
    if (!esSuperAdmin && miIglesiaId) {
      cargarMaestros(miIglesiaId)
    }
  }, [esSuperAdmin, miIglesiaId])

  useEffect(() => {
    setPaginaActual(1)
    const timer = setTimeout(cargarClases, 300)
    return () => clearTimeout(timer)
  }, [busqueda, esSuperAdmin, miIglesiaId])

  useEffect(() => {
    if (modalAbierto && form.iglesia_id) {
      cargarMaestros(form.iglesia_id)
    }
  }, [modalAbierto, form.iglesia_id])

  const opcionesIglesia = useMemo(() => {
    const mapa = new Map()
    iglesias.forEach((ig) => mapa.set(String(ig.id), ig.nombre))
    clases.forEach((c) => {
      if (c.iglesia_id && c.iglesias?.nombre) {
        mapa.set(String(c.iglesia_id), c.iglesias.nombre)
      }
    })
    return Array.from(mapa.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [iglesias, clases])

  const clasesFiltradas = useMemo(() => {
    return clases.filter((c) => {
      if (esSuperAdmin && filtroIglesia && String(c.iglesia_id) !== String(filtroIglesia)) {
        return false
      }
      if (filtroEstado === 'activas' && !c.activo) return false
      if (filtroEstado === 'inactivas' && c.activo) return false
      return true
    })
  }, [clases, esSuperAdmin, filtroIglesia, filtroEstado])

  const totalRegistros = clasesFiltradas.length
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / tamanoPagina))

  useEffect(() => {
    if (paginaActual > totalPaginas) {
      setPaginaActual(totalPaginas)
    }
  }, [paginaActual, totalPaginas])

  const indiceInicio = (paginaActual - 1) * tamanoPagina
  const indiceFin = Math.min(indiceInicio + tamanoPagina, totalRegistros)

  const clasesPaginadas = useMemo(
    () => clasesFiltradas.slice(indiceInicio, indiceFin),
    [clasesFiltradas, indiceInicio, indiceFin]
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
    (esSuperAdmin && filtroIglesia !== '') || filtroEstado !== 'todos'

  const limpiarFiltros = () => {
    setFiltroIglesia('')
    setFiltroEstado('todos')
    setPaginaActual(1)
  }

  const desglosePorClase = useMemo(() => {
    const mapa = new Map()

    for (const m of miembrosClase) {
      if (!m.clase_id) continue
      const prev = mapa.get(m.clase_id) || {
        activos: 0,
        inactivos: 0,
        sesiones: 0,
        sumaInvitados: 0,
      }
      if (m.activo === false) prev.inactivos += 1
      else prev.activos += 1
      mapa.set(m.clase_id, prev)
    }

    for (const s of sesionesClase) {
      if (!s.clase_id) continue
      const prev = mapa.get(s.clase_id) || {
        activos: 0,
        inactivos: 0,
        sesiones: 0,
        sumaInvitados: 0,
      }
      prev.sesiones += 1
      prev.sumaInvitados += calcularInvitadosSesion(s)
      mapa.set(s.clase_id, prev)
    }

    return mapa
  }, [miembrosClase, sesionesClase])

  const mapaMaestros = useMemo(() => new Map(maestros.map((m) => [m.id, m])), [maestros])

  const maestrosForm = useMemo(
    () =>
      maestros.filter(
        (m) => !form.iglesia_id || !m.iglesia_id || m.iglesia_id === form.iglesia_id
      ),
    [maestros, form.iglesia_id]
  )

  const abrirNuevo = () => {
    setErrorMsg('')
    setEditandoId(null)
    const iglesiaInicial = esSuperAdmin ? iglesias[0]?.id || '' : miIglesiaId || ''
    setForm({
      nombre: '',
      edad_min: '',
      edad_max: '',
      activo: true,
      iglesia_id: iglesiaInicial,
      maestro_id: '',
    })
    setModalAbierto(true)
  }

  const abrirEditar = (clase) => {
    setErrorMsg('')
    setEditandoId(clase.id)
    setForm({
      nombre: clase.nombre || '',
      edad_min: clase.edad_min ?? '',
      edad_max: clase.edad_max ?? '',
      activo: clase.activo ?? true,
      iglesia_id: clase.iglesia_id || '',
      maestro_id: clase.maestro_id || '',
    })
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    setModalAbierto(false)
    setErrorMsg('')
  }

  const guardarClase = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    const edadMin = form.edad_min !== '' ? parseInt(form.edad_min, 10) : null
    const edadMax = form.edad_max !== '' ? parseInt(form.edad_max, 10) : null

    if (edadMin !== null && edadMax !== null && edadMin > edadMax) {
      setErrorMsg('La edad mínima no puede ser mayor que la edad máxima.')
      return
    }

    const iglesiaFinal = esSuperAdmin ? form.iglesia_id : miIglesiaId
    if (!iglesiaFinal) {
      setErrorMsg('Debes seleccionar una iglesia.')
      return
    }

    setGuardando(true)
    const payload = {
      nombre: form.nombre.trim(),
      edad_min: edadMin,
      edad_max: edadMax,
      activo: form.activo,
      iglesia_id: iglesiaFinal,
      maestro_id: form.maestro_id || null,
    }

    let error
    if (editandoId) {
      const res = await supabase.from('clases').update(payload).eq('id', editandoId)
      error = res.error
    } else {
      const res = await supabase.from('clases').insert([payload])
      error = res.error
    }

    setGuardando(false)
    if (error) {
      setErrorMsg('Error al guardar: ' + error.message)
    } else {
      setModalAbierto(false)
      cargarClases()
    }
  }

  const eliminarClase = async (id, nombre) => {
    if (!window.confirm(`¿Seguro que deseas eliminar la clase "${nombre}"?`)) return
    const { error } = await supabase.from('clases').delete().eq('id', id)
    if (error) {
      setErrorMsg('Error al eliminar: ' + error.message)
    } else {
      cargarClases()
    }
  }

  const formatearRango = (min, max) => {
    if (min !== null && max !== null) return `${min} a ${max} años`
    if (min !== null) return `${min}+ años`
    if (max !== null) return `Hasta ${max} años`
    return 'Sin rango definido'
  }

  const renderMaestro = (maestroId) => {
    if (!maestroId) return <span className="text-slate-400">Sin asignar</span>
    const m = mapaMaestros.get(maestroId)
    if (!m) return <span className="text-slate-600">Asignado</span>
    const nombre = obtenerNombreMaestro(m)
    return (
      <div>
        {nombre && <div className="font-medium text-slate-800">{nombre}</div>}
        {m.email && (
          <div className={nombre ? 'text-xs text-slate-500' : 'text-sm text-slate-700'}>
            {m.email}
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <BookOpen className="text-indigo-600" size={26} />
            Clases
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {totalRegistros} {totalRegistros === 1 ? 'clase registrada' : 'clases registradas'} por
            rango de edad
            {hayFiltrosActivos && ` (de ${clases.length} totales)`}
          </p>
        </div>

        <button
          onClick={abrirNuevo}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition shadow-sm"
        >
          <Plus size={18} />
          Nueva Clase
        </button>
      </div>

      {/* Buscador y filtros alineados en una fila */}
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
            placeholder="Buscar clase por nombre..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {esSuperAdmin && (
          <select
            value={filtroIglesia}
            onChange={(e) => {
              setFiltroIglesia(e.target.value)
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
          <option value="activas">Activas</option>
          <option value="inactivas">Inactivas</option>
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
          <div className="p-8 text-center text-slate-500 text-sm">Cargando clases...</div>
        ) : clasesFiltradas.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            Aún no hay clases registradas.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Clase</th>
                    <th className="py-3 px-4">Rango de edad</th>
                    <th className="py-3 px-4">Maestro</th>
                    {esSuperAdmin && <th className="py-3 px-4">Iglesia</th>}
                    <th className="py-3 px-4 text-center">Alumnos</th>
                    <th className="py-3 px-4 text-center">Sesiones ({anioActual})</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {clasesPaginadas.map((clase) => {
                    const stats = desglosePorClase.get(clase.id) || {
                      activos: 0,
                      inactivos: 0,
                      sesiones: 0,
                      sumaInvitados: 0,
                    }
                    const promInvitados =
                      stats.sesiones > 0
                        ? (stats.sumaInvitados / stats.sesiones).toFixed(1)
                        : '0.0'

                    return (
                      <tr key={clase.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 font-medium text-slate-800">{clase.nombre}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {formatearRango(clase.edad_min, clase.edad_max)}
                        </td>
                        <td className="py-3 px-4">{renderMaestro(clase.maestro_id)}</td>
                        {esSuperAdmin && (
                          <td className="py-3 px-4 text-slate-600">
                            {clase.iglesias?.nombre || '-'}
                          </td>
                        )}
                        <td className="py-3 px-4 text-center">
                          <div className="font-semibold text-slate-800">{stats.activos}</div>
                          <div className="text-[11px] text-slate-500">
                            Inactivos: {stats.inactivos}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="font-semibold text-slate-800">{stats.sesiones}</div>
                          <div className="text-[11px] text-slate-500">
                            Inv. prom: {promInvitados}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              clase.activo
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {clase.activo ? 'Activa' : 'Inactiva'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => abrirEditar(clase)}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              onClick={() => eliminarClase(clase.id, clase.nombre)}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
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
                {editandoId ? 'Editar Clase' : 'Nueva Clase'}
              </h2>
              <button onClick={cerrarModal} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarClase} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre de la clase *
                </label>
                <input
                  type="text"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Ej. Corderitos, Jóvenes, Adultos"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Edad mínima
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={form.edad_min}
                    onChange={(e) => setForm({ ...form, edad_min: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Ej. 6"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Edad máxima
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={form.edad_max}
                    onChange={(e) => setForm({ ...form, edad_max: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Ej. 11"
                  />
                </div>
              </div>

              {esSuperAdmin && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Iglesia *
                  </label>
                  <select
                    required
                    value={form.iglesia_id}
                    onChange={(e) =>
                      setForm({ ...form, iglesia_id: e.target.value, maestro_id: '' })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Selecciona una iglesia...</option>
                    {iglesias.map((ig) => (
                      <option key={ig.id} value={ig.id}>
                        {ig.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Maestro asignado
                </label>
                <select
                  value={form.maestro_id || ''}
                  onChange={(e) => setForm({ ...form, maestro_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Sin asignar</option>
                  {maestrosForm.map((m) => {
                    const nombre = obtenerNombreMaestro(m)
                    return (
                      <option key={m.id} value={m.id}>
                        {nombre ? `${nombre} (${m.email})` : m.email}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Estado</label>
                <select
                  value={form.activo ? 'true' : 'false'}
                  onChange={(e) => setForm({ ...form, activo: e.target.value === 'true' })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="true">Activa</option>
                  <option value="false">Inactiva</option>
                </select>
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