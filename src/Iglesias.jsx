import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabaseClient'
import {
  Church,
  Plus,
  Pencil,
  Trash2,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react'
import { validarEmail, validarTelefono, limpiarTelefonoInput } from './validaciones'

export default function Iglesias() {
  const [iglesias, setIglesias] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Filtros por columna
  const [filtroPais, setFiltroPais] = useState('')
  const [filtroCiudad, setFiltroCiudad] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'activas' | 'inactivas'

  // Paginación
  const [paginaActual, setPaginaActual] = useState(1)
  const [tamanoPagina, setTamanoPagina] = useState(10)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [form, setForm] = useState({
    nombre: '',
    pais: '',
    ciudad: '',
    correo: '',
    telefono: '',
    activo: true,
    pastor_id: null,
  })

  // Estados para el buscador desplegable de pastor
  const [busquedaPastor, setBusquedaPastor] = useState('')
  const [resultadosPastor, setResultadosPastor] = useState([])
  const [buscandoPastor, setBuscandoPastor] = useState(false)
  const [mostrarListaPastor, setMostrarListaPastor] = useState(false)

  // Refs y posición para el Portal
  const inputPastorRef = useRef(null)
  const dropdownRef = useRef(null)
  const [dropdownPos, setDropdownPos] = useState({
    top: 0,
    left: 0,
    width: 0,
    openUp: false,
  })

  const actualizarPosicionDropdown = () => {
    if (!inputPastorRef.current) return
    const rect = inputPastorRef.current.getBoundingClientRect()
    const espacioAbajo = window.innerHeight - rect.bottom
    const alturaEstimada = 240
    const openUp = espacioAbajo < alturaEstimada && rect.top > espacioAbajo

    setDropdownPos({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      openUp,
    })
  }

  useEffect(() => {
    if (!mostrarListaPastor) return
    actualizarPosicionDropdown()

    const handleResize = () => actualizarPosicionDropdown()
    const handleClickOutside = (e) => {
      if (
        inputPastorRef.current &&
        !inputPastorRef.current.contains(e.target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target)
      ) {
        setMostrarListaPastor(false)
      }
    }

    window.addEventListener('resize', handleResize)
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      window.removeEventListener('resize', handleResize)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [mostrarListaPastor])

  const cargarIglesias = async () => {
    setLoading(true)
    setErrorMsg('')
    const { data, error } = await supabase
      .from('iglesias')
      .select('*, pastor_miembro:miembros!iglesias_pastor_id_fkey(id, nombre_completo)')
      .order('nombre', { ascending: true })

    if (error) {
      setErrorMsg('Error al cargar iglesias: ' + error.message)
    } else {
      setIglesias(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarIglesias()
  }, [])

  // Opciones únicas para filtros de País y Ciudad
  const opcionesPais = useMemo(() => {
    const setPaises = new Set(
      iglesias.map((ig) => (ig.pais || '').trim()).filter(Boolean)
    )
    return Array.from(setPaises).sort((a, b) => a.localeCompare(b))
  }, [iglesias])

  const opcionesCiudad = useMemo(() => {
    const base = filtroPais
      ? iglesias.filter((ig) => (ig.pais || '').trim() === filtroPais)
      : iglesias
    const setCiudades = new Set(
      base.map((ig) => (ig.ciudad || '').trim()).filter(Boolean)
    )
    return Array.from(setCiudades).sort((a, b) => a.localeCompare(b))
  }, [iglesias, filtroPais])

  // Filtrado por búsqueda + columnas
  const iglesiasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return iglesias.filter((ig) => {
      if (q && !(ig.nombre || '').toLowerCase().includes(q)) return false
      if (filtroPais && (ig.pais || '').trim() !== filtroPais) return false
      if (filtroCiudad && (ig.ciudad || '').trim() !== filtroCiudad) return false
      if (filtroEstado === 'activas' && !ig.activo) return false
      if (filtroEstado === 'inactivas' && ig.activo) return false
      return true
    })
  }, [iglesias, busqueda, filtroPais, filtroCiudad, filtroEstado])

  const totalRegistros = iglesiasFiltradas.length
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / tamanoPagina))

  useEffect(() => {
    if (paginaActual > totalPaginas) {
      setPaginaActual(totalPaginas)
    }
  }, [paginaActual, totalPaginas])

  const indiceInicio = (paginaActual - 1) * tamanoPagina
  const indiceFin = Math.min(indiceInicio + tamanoPagina, totalRegistros)

  const iglesiasPaginadas = useMemo(
    () => iglesiasFiltradas.slice(indiceInicio, indiceFin),
    [iglesiasFiltradas, indiceInicio, indiceFin]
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
    busqueda.trim() !== '' ||
    filtroPais !== '' ||
    filtroCiudad !== '' ||
    filtroEstado !== 'todos'

  const limpiarFiltros = () => {
    setBusqueda('')
    setFiltroPais('')
    setFiltroCiudad('')
    setFiltroEstado('todos')
    setPaginaActual(1)
  }

  // Búsqueda en tiempo real de miembros de ESA iglesia (hasta 50 para mostrar más opciones)
  useEffect(() => {
    if (!modalAbierto || !editandoId || !mostrarListaPastor) return

    const timer = setTimeout(async () => {
      setBuscandoPastor(true)
      let query = supabase
        .from('miembros')
        .select('id, nombre_completo, telefono')
        .eq('iglesia_id', editandoId)
        .order('nombre_completo', { ascending: true })
        .limit(50)

      if (busquedaPastor.trim() !== '') {
        query = query.ilike('nombre_completo', `%${busquedaPastor.trim()}%`)
      }

      const { data } = await query
      setResultadosPastor(data || [])
      setBuscandoPastor(false)
    }, 250)

    return () => clearTimeout(timer)
  }, [busquedaPastor, editandoId, modalAbierto, mostrarListaPastor])

  const abrirNuevo = () => {
    setErrorMsg('')
    setEditandoId(null)
    setForm({
      nombre: '',
      pais: '',
      ciudad: '',
      correo: '',
      telefono: '',
      activo: true,
      pastor_id: null,
    })
    setBusquedaPastor('')
    setResultadosPastor([])
    setMostrarListaPastor(false)
    setModalAbierto(true)
  }

  const abrirEditar = (ig) => {
    setErrorMsg('')
    setEditandoId(ig.id)
    setForm({
      nombre: ig.nombre || '',
      pais: ig.pais || '',
      ciudad: ig.ciudad || '',
      correo: ig.correo || '',
      telefono: ig.telefono || '',
      activo: ig.activo ?? true,
      pastor_id: ig.pastor_id || null,
    })
    setBusquedaPastor(ig.pastor_miembro?.nombre_completo || '')
    setResultadosPastor([])
    setMostrarListaPastor(false)
    setModalAbierto(true)
  }

  const seleccionarPastor = (miembro) => {
    setForm((prev) => ({ ...prev, pastor_id: miembro.id }))
    setBusquedaPastor(miembro.nombre_completo)
    setMostrarListaPastor(false)
  }

  const quitarPastor = () => {
    setForm((prev) => ({ ...prev, pastor_id: null }))
    setBusquedaPastor('')
    setResultadosPastor([])
    setMostrarListaPastor(false)
  }

  const guardarIglesia = async (e) => {
    e.preventDefault()

    if (!form.nombre.trim()) {
      setErrorMsg('El nombre de la iglesia es obligatorio.')
      return
    }

    const checkCorreo = validarEmail(form.correo)
    if (!checkCorreo.valido) {
      setErrorMsg(checkCorreo.mensaje)
      return
    }

    const checkTel = validarTelefono(form.telefono)
    if (!checkTel.valido) {
      setErrorMsg(checkTel.mensaje)
      return
    }

    setGuardando(true)
    setErrorMsg('')

    const payload = {
      nombre: form.nombre.trim(),
      pais: form.pais.trim() || null,
      ciudad: form.ciudad.trim() || null,
      correo: form.correo.trim() || null,
      telefono: form.telefono.trim() || null,
      activo: form.activo,
      pastor_id: editandoId ? form.pastor_id || null : null,
    }

    let error
    if (editandoId) {
      const res = await supabase.from('iglesias').update(payload).eq('id', editandoId)
      error = res.error
    } else {
      const res = await supabase.from('iglesias').insert([payload])
      error = res.error
    }

    setGuardando(false)

    if (error) {
      setErrorMsg('Error al guardar: ' + error.message)
    } else {
      setModalAbierto(false)
      setMostrarListaPastor(false)
      cargarIglesias()
    }
  }

  const eliminarIglesia = async (ig) => {
    const ok = window.confirm(
      `¿Eliminar la iglesia "${ig.nombre}"? Esta acción no se puede deshacer.`
    )
    if (!ok) return

    const { error } = await supabase.from('iglesias').delete().eq('id', ig.id)
    if (error) {
      setErrorMsg('Error al eliminar: ' + error.message)
    } else {
      cargarIglesias()
    }
  }

  return (
    <div>
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Church className="text-indigo-600" size={26} />
            Iglesias
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {totalRegistros}{' '}
            {totalRegistros === 1 ? 'iglesia encontrada' : 'iglesias encontradas'}
            {hayFiltrosActivos && ` (de ${iglesias.length} totales)`}
          </p>
        </div>

        <button
          onClick={abrirNuevo}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg font-medium transition shadow-sm"
        >
          <Plus size={18} />
          Nueva Iglesia
        </button>
      </div>

      {/* Buscador y filtros por columna */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={18}
          />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value)
              setPaginaActual(1)
            }}
            placeholder="Buscar iglesia por nombre..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <select
          value={filtroPais}
          onChange={(e) => {
            setFiltroPais(e.target.value)
            setFiltroCiudad('')
            setPaginaActual(1)
          }}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todos los países</option>
          {opcionesPais.map((pais) => (
            <option key={pais} value={pais}>
              {pais}
            </option>
          ))}
        </select>

        <select
          value={filtroCiudad}
          onChange={(e) => {
            setFiltroCiudad(e.target.value)
            setPaginaActual(1)
          }}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todas las ciudades</option>
          {opcionesCiudad.map((ciudad) => (
            <option key={ciudad} value={ciudad}>
              {ciudad}
            </option>
          ))}
        </select>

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

      {/* Tabla */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-4">Nombre</th>
                <th className="py-3.5 px-4">País</th>
                <th className="py-3.5 px-4">Ciudad</th>
                <th className="py-3.5 px-4">Pastor</th>
                <th className="py-3.5 px-4">Estado</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    Cargando iglesias...
                  </td>
                </tr>
              ) : iglesiasPaginadas.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    No se encontraron iglesias.
                  </td>
                </tr>
              ) : (
                iglesiasPaginadas.map((ig) => (
                  <tr key={ig.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4 font-medium text-slate-800">{ig.nombre}</td>
                    <td className="py-3.5 px-4 text-slate-600">{ig.pais || '—'}</td>
                    <td className="py-3.5 px-4 text-slate-600">{ig.ciudad || '—'}</td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {ig.pastor_miembro?.nombre_completo ? (
                        ig.pastor_miembro.nombre_completo
                      ) : (
                        <span className="italic text-slate-400">Sin asignar</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          ig.activo
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {ig.activo ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => abrirEditar(ig)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition mr-1"
                        title="Editar"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => eliminarIglesia(ig)}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Eliminar"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de paginación */}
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
      </div>

      {/* Modal Crear / Editar */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header fijo */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-slate-800">
                {editandoId ? 'Editar Iglesia' : 'Nueva Iglesia'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalAbierto(false)
                  setMostrarListaPastor(false)
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            {/* Body con scroll */}
            <form
              id="form-iglesia"
              onSubmit={guardarIglesia}
              onScroll={() => setMostrarListaPastor(false)}
              className="px-6 py-4 space-y-4 overflow-y-auto flex-1"
            >
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">País</label>
                  <input
                    type="text"
                    value={form.pais}
                    onChange={(e) => setForm({ ...form, pais: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    value={form.ciudad}
                    onChange={(e) => setForm({ ...form, ciudad: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Correo</label>
                  <input
                    type="email"
                    value={form.correo}
                    onChange={(e) => setForm({ ...form, correo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={form.telefono}
                    onChange={(e) =>
                      setForm({ ...form, telefono: limpiarTelefonoInput(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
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

              {/* Buscador de Pastor (solo al editar una iglesia existente) */}
              {editandoId && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Pastor (buscar miembro)
                  </label>
                  <div ref={inputPastorRef} className="relative">
                    <Search
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      size={16}
                    />
                    <input
                      type="text"
                      value={busquedaPastor}
                      onFocus={() => {
                        setMostrarListaPastor(true)
                        actualizarPosicionDropdown()
                      }}
                      onChange={(e) => {
                        setBusquedaPastor(e.target.value)
                        setMostrarListaPastor(true)
                        actualizarPosicionDropdown()
                        if (e.target.value === '') {
                          setForm((prev) => ({ ...prev, pastor_id: null }))
                        }
                      }}
                      placeholder="Escribe el nombre del miembro..."
                      className="w-full pl-9 pr-8 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {(busquedaPastor || form.pastor_id) && (
                      <button
                        type="button"
                        onClick={quitarPastor}
                        title="Quitar pastor"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </form>

            {/* Footer siempre visible */}
            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2 shrink-0 bg-white">
              <button
                type="button"
                onClick={() => {
                  setModalAbierto(false)
                  setMostrarListaPastor(false)
                }}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="form-iglesia"
                disabled={guardando}
                className="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dropdown de Pastor renderizado en document.body vía Portal */}
      {modalAbierto &&
        mostrarListaPastor &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: 'fixed',
              left: `${dropdownPos.left}px`,
              width: `${dropdownPos.width}px`,
              top: dropdownPos.openUp ? 'auto' : `${dropdownPos.top}px`,
              bottom: dropdownPos.openUp
                ? `${window.innerHeight - dropdownPos.top}px`
                : 'auto',
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100"
          >
            {buscandoPastor ? (
              <div className="px-3 py-2.5 text-sm text-slate-400">
                Buscando miembros...
              </div>
            ) : resultadosPastor.length === 0 ? (
              <div className="px-3 py-2.5 text-sm text-slate-400">
                No se encontraron miembros.
              </div>
            ) : (
              resultadosPastor.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => seleccionarPastor(m)}
                  className="w-full text-left px-3 py-2.5 text-sm hover:bg-indigo-50 flex items-center justify-between gap-2 transition"
                >
                  <span className="font-medium text-slate-700 truncate">
                    {m.nombre_completo}
                  </span>
                  {m.telefono && (
                    <span className="text-xs text-slate-400 shrink-0">{m.telefono}</span>
                  )}
                </button>
              ))
            )}
          </div>,
          document.body
        )}
    </div>
  )
}