import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { validarEmail, validarTelefono, limpiarTelefonoInput } from './validaciones'
import { Users, Plus, Pencil, Trash2, X, Search, CheckCircle2 } from 'lucide-react'
import Paginacion from './Paginacion'

const POR_PAGINA = 10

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
  const [pagina, setPagina] = useState(1)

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
    setPagina(1)
    const timer = setTimeout(cargarMiembros, 300)
    return () => clearTimeout(timer)
  }, [busqueda])

  // Recarga las clases disponibles cuando cambia la iglesia seleccionada en el formulario
  useEffect(() => {
    if (!modalAbierto) return
    const idIglesia = esSuperAdmin ? form.iglesia_id : (miIglesiaId || form.iglesia_id)
    cargarClases(idIglesia)
  }, [form.iglesia_id, modalAbierto, esSuperAdmin, miIglesiaId])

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
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    setModalAbierto(false)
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

  const totalPaginas = Math.ceil(miembros.length / POR_PAGINA)
  const miembrosPaginados = miembros.slice(
    (pagina - 1) * POR_PAGINA,
    pagina * POR_PAGINA
  )

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Users className="text-indigo-600" size={26} />
            Miembros
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {miembros.length} {miembros.length === 1 ? 'miembro registrado' : 'miembros registrados'}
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

      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar miembro por nombre..."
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
          <div className="p-8 text-center text-slate-500 text-sm">Cargando miembros...</div>
        ) : miembros.length === 0 ? (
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

            <Paginacion
              pagina={pagina}
              totalPaginas={totalPaginas}
              totalItems={miembros.length}
              porPagina={POR_PAGINA}
              onChange={setPagina}
            />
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
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Iglesia *
                  </label>
                  <select
                    required
                    value={form.iglesia_id}
                    onChange={(e) =>
                      setForm({ ...form, iglesia_id: e.target.value, clase_id: '' })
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