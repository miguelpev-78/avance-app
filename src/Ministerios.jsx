import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import { HandHeart, Plus, Pencil, Trash2, X, Search, Users, UserPlus, Check } from 'lucide-react'
import Paginacion from './Paginacion'

const POR_PAGINA = 10

const normalizar = (txt = '') =>
  String(txt)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export default function Ministerios({ user }) {
  const rol = user?.app_metadata?.rol || 'admin'
  const esSuperAdmin = rol === 'super_admin'
  const miIglesiaId = user?.app_metadata?.iglesia_id || null

  const [ministerios, setMinisterios] = useState([])
  const [asignaciones, setAsignaciones] = useState([])
  const [iglesias, setIglesias] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [pagina, setPagina] = useState(1)

  // Modal CRUD de Ministerio
  const [modalAbierto, setModalAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [form, setForm] = useState({
    nombre: '',
    descripcion: '',
    activo: true,
    iglesia_id: esSuperAdmin ? '' : miIglesiaId || '',
  })

  // Modal Equipo (miembros que sirven)
  const [modalEquipo, setModalEquipo] = useState(false)
  const [ministerioSel, setMinisterioSel] = useState(null)
  const [equipo, setEquipo] = useState([])
  const [miembrosDisponibles, setMiembrosDisponibles] = useState([])
  const [nuevoMiembroId, setNuevoMiembroId] = useState('')
  const [busquedaMiembro, setBusquedaMiembro] = useState('')
  const [nuevoRol, setNuevoRol] = useState('Servidor')
  const [cargandoEquipo, setCargandoEquipo] = useState(false)
  const [errorEquipo, setErrorEquipo] = useState('')

  const cargarIglesias = async () => {
    if (!esSuperAdmin) return
    const { data } = await supabase
      .from('iglesias')
      .select('id, nombre')
      .order('nombre', { ascending: true })
    setIglesias(data || [])
  }

  const cargarAsignaciones = async (idsMinisterios) => {
    if (!idsMinisterios || idsMinisterios.length === 0) {
      setAsignaciones([])
      return
    }
    const { data, error } = await supabase
      .from('ministerio_miembros')
      .select('ministerio_id, rol')
      .in('ministerio_id', idsMinisterios)

    if (!error) {
      setAsignaciones(data || [])
    }
  }

  const cargarMinisterios = async () => {
    setLoading(true)
    setErrorMsg('')
    let query = supabase
      .from('ministerios')
      .select('*, iglesias(id, nombre)')
      .order('nombre', { ascending: true })

    if (!esSuperAdmin && miIglesiaId) {
      query = query.eq('iglesia_id', miIglesiaId)
    }

    if (busqueda.trim() !== '') {
      query = query.ilike('nombre', `%${busqueda.trim()}%`)
    }

    const { data, error } = await query
    if (error) {
      setErrorMsg('Error al cargar ministerios: ' + error.message)
      setMinisterios([])
      setAsignaciones([])
    } else {
      const lista = data || []
      setMinisterios(lista)
      await cargarAsignaciones(lista.map((m) => m.id))
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarIglesias()
  }, [esSuperAdmin])

  useEffect(() => {
    setPagina(1)
    const timer = setTimeout(cargarMinisterios, 300)
    return () => clearTimeout(timer)
  }, [busqueda, esSuperAdmin, miIglesiaId])

  const resumenPorMinisterio = useMemo(() => {
    const mapa = new Map()
    for (const row of asignaciones) {
      const prev = mapa.get(row.ministerio_id) || {
        total: 0,
        lideres: 0,
        coordinadores: 0,
        servidores: 0,
      }
      prev.total += 1
      const r = normalizar(row.rol || '')
      if (r.includes('lider')) prev.lideres += 1
      else if (r.includes('coordinador')) prev.coordinadores += 1
      else prev.servidores += 1
      mapa.set(row.ministerio_id, prev)
    }
    return mapa
  }, [asignaciones])

  const abrirNuevo = () => {
    setErrorMsg('')
    setEditandoId(null)
    setForm({
      nombre: '',
      descripcion: '',
      activo: true,
      iglesia_id: esSuperAdmin ? iglesias[0]?.id || '' : miIglesiaId || '',
    })
    setModalAbierto(true)
  }

  const abrirEditar = (min) => {
    setErrorMsg('')
    setEditandoId(min.id)
    setForm({
      nombre: min.nombre || '',
      descripcion: min.descripcion || '',
      activo: min.activo ?? true,
      iglesia_id: min.iglesia_id || '',
    })
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    setModalAbierto(false)
    setErrorMsg('')
  }

  const guardarMinisterio = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    const iglesiaFinal = esSuperAdmin ? form.iglesia_id : miIglesiaId || form.iglesia_id
    if (!iglesiaFinal) {
      setErrorMsg('Debes seleccionar una iglesia.')
      return
    }

    setGuardando(true)
    const payload = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim() || null,
      activo: form.activo,
      iglesia_id: iglesiaFinal,
    }

    let error
    if (editandoId) {
      const res = await supabase.from('ministerios').update(payload).eq('id', editandoId)
      error = res.error
    } else {
      const res = await supabase.from('ministerios').insert([payload])
      error = res.error
    }

    setGuardando(false)
    if (error) {
      setErrorMsg('Error al guardar: ' + error.message)
    } else {
      setModalAbierto(false)
      cargarMinisterios()
    }
  }

  const eliminarMinisterio = async (id, nombre) => {
    if (!window.confirm(`¿Seguro que deseas eliminar el ministerio "${nombre}"?`)) return
    const { error } = await supabase.from('ministerios').delete().eq('id', id)
    if (error) {
      setErrorMsg('Error al eliminar: ' + error.message)
    } else {
      cargarMinisterios()
    }
  }

  // --- Funciones del modal de Equipo ---
  const abrirEquipo = async (min) => {
    setMinisterioSel(min)
    setModalEquipo(true)
    setErrorEquipo('')
    setNuevoMiembroId('')
    setBusquedaMiembro('')
    setNuevoRol('Servidor')
    await cargarEquipoYMiembros(min)
  }

  const cargarEquipoYMiembros = async (min) => {
    setCargandoEquipo(true)
    setErrorEquipo('')

    const [resEquipo, resMiembros] = await Promise.all([
      supabase
        .from('ministerio_miembros')
        .select('id, rol, miembro_id, miembros(id, nombre_completo, telefono)')
        .eq('ministerio_id', min.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('miembros')
        .select('id, nombre_completo')
        .eq('iglesia_id', min.iglesia_id)
        .eq('activo', true)
        .order('nombre_completo', { ascending: true }),
    ])

    if (resEquipo.error) {
      setErrorEquipo('Error al cargar equipo: ' + resEquipo.error.message)
    } else {
      setEquipo(resEquipo.data || [])
    }

    if (resMiembros.error) {
      setErrorEquipo('Error al cargar miembros: ' + resMiembros.error.message)
    } else {
      setMiembrosDisponibles(resMiembros.data || [])
    }

    setCargandoEquipo(false)
  }

  const agregarAlEquipo = async (e) => {
    e.preventDefault()
    if (!nuevoMiembroId || !ministerioSel) return
    setErrorEquipo('')

    const { error } = await supabase.from('ministerio_miembros').insert([
      {
        iglesia_id: ministerioSel.iglesia_id,
        ministerio_id: ministerioSel.id,
        miembro_id: nuevoMiembroId,
        rol: nuevoRol,
      },
    ])

    if (error) {
      setErrorEquipo(
        error.code === '23505'
          ? 'Ese miembro ya está asignado a este ministerio.'
          : 'Error al asignar: ' + error.message
      )
    } else {
      setNuevoMiembroId('')
      setBusquedaMiembro('')
      setNuevoRol('Servidor')
      await Promise.all([
        cargarEquipoYMiembros(ministerioSel),
        cargarAsignaciones(ministerios.map((m) => m.id)),
      ])
    }
  }

  const quitarDelEquipo = async (idRegistro) => {
    const { error } = await supabase.from('ministerio_miembros').delete().eq('id', idRegistro)
    if (error) {
      setErrorEquipo('Error al quitar: ' + error.message)
    } else {
      await Promise.all([
        cargarEquipoYMiembros(ministerioSel),
        cargarAsignaciones(ministerios.map((m) => m.id)),
      ])
    }
  }

  const idsEnEquipo = new Set(equipo.map((item) => item.miembro_id))
  const opcionesMiembros = miembrosDisponibles.filter((m) => !idsEnEquipo.has(m.id))
  const opcionesFiltradas = opcionesMiembros.filter((m) => {
    const q = normalizar(busquedaMiembro.trim())
    if (!q) return true
    return normalizar(m.nombre_completo || '').includes(q)
  })
  const miembroSeleccionado = opcionesMiembros.find((m) => m.id === nuevoMiembroId)

  const totalPaginas = Math.ceil(ministerios.length / POR_PAGINA)
  const ministeriosPaginados = ministerios.slice(
    (pagina - 1) * POR_PAGINA,
    pagina * POR_PAGINA
  )

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <HandHeart className="text-indigo-600" size={26} />
            Ministerios
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {ministerios.length}{' '}
            {ministerios.length === 1 ? 'ministerio registrado' : 'ministerios registrados'}
          </p>
        </div>

        <button
          onClick={abrirNuevo}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition shadow-sm"
        >
          <Plus size={18} />
          Nuevo Ministerio
        </button>
      </div>

      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar ministerio por nombre..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
        />
      </div>

      {errorMsg && !modalAbierto && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-sm">Cargando ministerios...</div>
        ) : ministerios.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            Aún no hay ministerios registrados.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Ministerio</th>
                    <th className="py-3 px-4">Descripción</th>
                    {esSuperAdmin && <th className="py-3 px-4">Iglesia</th>}
                    <th className="py-3 px-4 text-center">Equipo</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {ministeriosPaginados.map((min) => {
                    const stats = resumenPorMinisterio.get(min.id) || {
                      total: 0,
                      lideres: 0,
                      coordinadores: 0,
                      servidores: 0,
                    }

                    return (
                      <tr key={min.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 font-medium text-slate-800">{min.nombre}</td>
                        <td className="py-3 px-4 text-slate-600">{min.descripcion || '-'}</td>
                        {esSuperAdmin && (
                          <td className="py-3 px-4 text-slate-600">{min.iglesias?.nombre || '-'}</td>
                        )}
                        <td className="py-3 px-4 text-center">
                          <div className="font-semibold text-slate-800">{stats.total}</div>
                          <div className="text-[11px] text-slate-500">
                            L: {stats.lideres} · C: {stats.coordinadores} · S: {stats.servidores}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              min.activo
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {min.activo ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => abrirEquipo(min)}
                              title="Gestionar equipo"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition mr-1"
                            >
                              <Users size={15} />
                              Equipo
                            </button>
                            <button
                              onClick={() => abrirEditar(min)}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              onClick={() => eliminarMinisterio(min.id, min.nombre)}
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

            <Paginacion
              pagina={pagina}
              totalPaginas={totalPaginas}
              totalItems={ministerios.length}
              porPagina={POR_PAGINA}
              onChange={setPagina}
            />
          </>
        )}
      </div>

      {/* Modal Crear / Editar Ministerio */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">
                {editandoId ? 'Editar Ministerio' : 'Nuevo Ministerio'}
              </h2>
              <button onClick={cerrarModal} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarMinisterio} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre del ministerio *
                </label>
                <input
                  type="text"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Ej. Alabanza, Ujieres, Niños, Evangelismo"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
                <textarea
                  rows="3"
                  value={form.descripcion}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Breve descripción del área de servicio..."
                />
              </div>

              {esSuperAdmin && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Iglesia *
                  </label>
                  <select
                    required
                    value={form.iglesia_id}
                    onChange={(e) => setForm({ ...form, iglesia_id: e.target.value })}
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

      {/* Modal Equipo (Miembros que sirven) */}
      {modalEquipo && ministerioSel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Equipo de {ministerioSel.nombre}
                </h2>
                <p className="text-xs text-slate-500">
                  {equipo.length} {equipo.length === 1 ? 'miembro asignado' : 'miembros asignados'}
                </p>
              </div>
              <button
                onClick={() => setModalEquipo(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {errorEquipo && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {errorEquipo}
                </div>
              )}

              <form
                onSubmit={agregarAlEquipo}
                className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                  <UserPlus size={14} /> Agregar servidor
                </p>

                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={16}
                  />
                  <input
                    type="text"
                    value={busquedaMiembro}
                    onChange={(e) => {
                      setBusquedaMiembro(e.target.value)
                      if (nuevoMiembroId) setNuevoMiembroId('')
                    }}
                    placeholder="Buscar miembro por nombre..."
                    className="w-full pl-9 pr-8 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {busquedaMiembro && (
                    <button
                      type="button"
                      onClick={() => {
                        setBusquedaMiembro('')
                        setNuevoMiembroId('')
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      title="Limpiar búsqueda"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <div className="max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {opcionesMiembros.length === 0 ? (
                    <p className="p-3 text-center text-xs text-slate-400">
                      Todos los miembros activos ya están en este equipo.
                    </p>
                  ) : opcionesFiltradas.length === 0 ? (
                    <p className="p-3 text-center text-xs text-slate-400">
                      No se encontraron miembros con &quot;{busquedaMiembro}&quot;.
                    </p>
                  ) : (
                    opcionesFiltradas.map((m) => {
                      const seleccionado = nuevoMiembroId === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setNuevoMiembroId(m.id)
                            setBusquedaMiembro(m.nombre_completo || '')
                          }}
                          className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between transition ${
                            seleccionado
                              ? 'bg-indigo-50 text-indigo-700 font-medium'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">{m.nombre_completo}</span>
                          {seleccionado && <Check size={16} className="text-indigo-600 shrink-0" />}
                        </button>
                      )
                    })
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <select
                    value={nuevoRol}
                    onChange={(e) => setNuevoRol(e.target.value)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Líder">Líder</option>
                    <option value="Coordinador">Coordinador</option>
                    <option value="Servidor">Servidor</option>
                  </select>

                  <button
                    type="submit"
                    disabled={!nuevoMiembroId}
                    className="px-4 py-1.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50 transition"
                  >
                    {miembroSeleccionado ? 'Asignar' : 'Asignar'}
                  </button>
                </div>
              </form>

              {cargandoEquipo ? (
                <div className="py-6 text-center text-sm text-slate-500">Cargando equipo...</div>
              ) : equipo.length === 0 ? (
                <div className="py-6 text-center text-sm text-slate-500">
                  Aún no hay miembros asignados a este ministerio.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {equipo.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50 transition"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-800">
                          {item.miembros?.nombre_completo || 'Miembro'}
                        </p>
                        <p className="text-xs text-slate-500">{item.rol}</p>
                      </div>
                      <button
                        onClick={() => quitarDelEquipo(item.id)}
                        title="Quitar del ministerio"
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}