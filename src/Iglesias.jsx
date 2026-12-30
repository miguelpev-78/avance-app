import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { Church, Plus, Pencil, Trash2, X, Search } from 'lucide-react'
import { validarEmail, validarTelefono, limpiarTelefonoInput } from './validaciones'
import Paginacion from './Paginacion'

const POR_PAGINA = 10

export default function Iglesias() {
  const [iglesias, setIglesias] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [pagina, setPagina] = useState(1)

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

  const cargarIglesias = async () => {
    setLoading(true)
    setErrorMsg('')
    let query = supabase
      .from('iglesias')
      .select('*, pastor_miembro:miembros!iglesias_pastor_id_fkey(id, nombre_completo)')
      .order('nombre', { ascending: true })

    if (busqueda.trim() !== '') {
      query = query.ilike('nombre', `%${busqueda.trim()}%`)
    }

    const { data, error } = await query
    if (error) {
      setErrorMsg('Error al cargar iglesias: ' + error.message)
    } else {
      setIglesias(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    setPagina(1)
    const timer = setTimeout(cargarIglesias, 300)
    return () => clearTimeout(timer)
  }, [busqueda])

  // Búsqueda en tiempo real de miembros de ESA iglesia para asignar como pastor
  useEffect(() => {
    if (!modalAbierto || !editandoId || !mostrarListaPastor) return

    const timer = setTimeout(async () => {
      setBuscandoPastor(true)
      let query = supabase
        .from('miembros')
        .select('id, nombre_completo, telefono')
        .eq('iglesia_id', editandoId)
        .order('nombre_completo', { ascending: true })
        .limit(10)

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
  }

  const guardarIglesia = async (e) => {
    e.preventDefault()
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
      pastor_id: form.pastor_id || null,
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
      setErrorMsg('')
      setModalAbierto(false)
      cargarIglesias()
    }
  }

  const eliminarIglesia = async (id, nombre) => {
    if (!window.confirm(`¿Seguro que deseas eliminar la iglesia "${nombre}"?`)) return
    const { error } = await supabase.from('iglesias').delete().eq('id', id)
    if (error) {
      setErrorMsg('Error al eliminar: ' + error.message)
    } else {
      cargarIglesias()
    }
  }

  const totalPaginas = Math.ceil(iglesias.length / POR_PAGINA)
  const iglesiasPaginadas = iglesias.slice(
    (pagina - 1) * POR_PAGINA,
    pagina * POR_PAGINA
  )

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Church className="text-indigo-600" size={26} />
            Iglesias
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {iglesias.length} {iglesias.length === 1 ? 'iglesia registrada' : 'iglesias registradas'}
          </p>
        </div>

        <button
          onClick={abrirNuevo}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition shadow-sm"
        >
          <Plus size={18} />
          Nueva Iglesia
        </button>
      </div>

      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar iglesia por nombre..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
        />
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-sm">Cargando iglesias...</div>
        ) : iglesias.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">Aún no hay iglesias registradas.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Nombre</th>
                    <th className="py-3 px-4">País</th>
                    <th className="py-3 px-4">Ciudad</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Pastor</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {iglesiasPaginadas.map((ig) => (
                    <tr key={ig.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-medium text-slate-800">{ig.nombre}</td>
                      <td className="py-3 px-4 text-slate-600">{ig.pais || '-'}</td>
                      <td className="py-3 px-4 text-slate-600">{ig.ciudad || '-'}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <div className="flex flex-col">
                          <span>{ig.correo || '-'}</span>
                          {ig.telefono && (
                            <span className="text-xs text-slate-400">{ig.telefono}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {ig.pastor_miembro?.nombre_completo || (
                          <span className="text-slate-400 italic">Sin asignar</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            ig.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {ig.activo ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => abrirEditar(ig)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            onClick={() => eliminarIglesia(ig.id, ig.nombre)}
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
              totalItems={iglesias.length}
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
                {editandoId ? 'Editar Iglesia' : 'Nueva Iglesia'}
              </h2>
              <button
                onClick={() => {
                  setModalAbierto(false)
                  setErrorMsg('')
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarIglesia} className="p-6 space-y-4">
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
                  placeholder="Ej. Iglesia Central"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">País</label>
                  <input
                    type="text"
                    value={form.pais}
                    onChange={(e) => setForm({ ...form, pais: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Ej. Costa Rica"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Ciudad</label>
                  <input
                    type="text"
                    value={form.ciudad}
                    onChange={(e) => setForm({ ...form, ciudad: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Ej. Liberia"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Correo</label>
                  <input
                    type="email"
                    value={form.correo}
                    onChange={(e) => setForm({ ...form, correo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="contacto@iglesia.org"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    value={form.telefono}
                    onChange={(e) =>
                      setForm({ ...form, telefono: limpiarTelefonoInput(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Ej. 2666-0000"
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

              {/* Buscador desplegable de Pastor (solo al editar) */}
              {editandoId ? (
                <div className="relative">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Pastor (buscar miembro)
                  </label>
                  <div className="relative">
                    <Search
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      size={16}
                    />
                    <input
                      type="text"
                      value={busquedaPastor}
                      onFocus={() => setMostrarListaPastor(true)}
                      onChange={(e) => {
                        setBusquedaPastor(e.target.value)
                        setMostrarListaPastor(true)
                        if (form.pastor_id) {
                          setForm((prev) => ({ ...prev, pastor_id: null }))
                        }
                      }}
                      placeholder="Escribe el nombre del miembro..."
                      className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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

                  {mostrarListaPastor && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {buscandoPastor ? (
                        <div className="px-3 py-2 text-xs text-slate-500">Buscando...</div>
                      ) : resultadosPastor.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">
                          No se encontraron miembros en esta iglesia.
                        </div>
                      ) : (
                        resultadosPastor.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => seleccionarPastor(m)}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 transition flex items-center justify-between"
                          >
                            <span className="font-medium text-slate-800">{m.nombre_completo}</span>
                            {m.telefono && (
                              <span className="text-xs text-slate-400">{m.telefono}</span>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                  <p className="text-xs text-slate-400 mt-1">
                    {form.pastor_id ? 'Miembro seleccionado.' : 'Selecciona un miembro de la lista.'}
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  Primero guarda la iglesia; luego podrás registrar sus miembros y asignar al pastor desde aquí.
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalAbierto(false)
                    setErrorMsg('')
                  }}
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