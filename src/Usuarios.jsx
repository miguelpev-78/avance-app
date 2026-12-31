import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import { ShieldCheck, Pencil, X, Search, RefreshCw } from 'lucide-react'
import Paginacion from './Paginacion'

const POR_PAGINA = 10

const MODULOS_DISPONIBLES = [
  { id: 'miembros', label: 'Miembros' },
  { id: 'clases', label: 'Clases' },
  { id: 'ministerios', label: 'Ministerios' },
  { id: 'asistencia', label: 'Asistencia' },
  { id: 'fuente_de_luz', label: 'Fuente de Luz' },
]

const ETIQUETAS_ROL = {
  super_admin: { label: 'Super Admin', cls: 'bg-purple-50 text-purple-700' },
  admin: { label: 'Admin Iglesia', cls: 'bg-indigo-50 text-indigo-700' },
  admin_iglesia: { label: 'Admin Iglesia', cls: 'bg-indigo-50 text-indigo-700' },
  privilegiado: { label: 'Privilegiado', cls: 'bg-amber-50 text-amber-700' },
  estandar: { label: 'Estándar', cls: 'bg-emerald-50 text-emerald-700' },
  maestro: { label: 'Estándar (Maestro)', cls: 'bg-emerald-50 text-emerald-700' },
  cliente: { label: 'Cliente (Solo lectura)', cls: 'bg-slate-100 text-slate-700' },
}

const normalizarModulo = (mod) => (mod === 'fuente_luz' ? 'fuente_de_luz' : mod)

const normalizarModulos = (mods) => {
  if (!Array.isArray(mods)) return []
  return [...new Set(mods.map(normalizarModulo).filter(Boolean))]
}

const normalizarRol = (rol) => {
  if (rol === 'admin_iglesia') return 'admin'
  if (rol === 'maestro') return 'estandar'
  return rol || 'estandar'
}

export default function Usuarios({ user }) {
  const rolActual = normalizarRol(user?.app_metadata?.rol || 'admin')
  const esSuperAdmin = rolActual === 'super_admin'
  const miIglesiaId = user?.app_metadata?.iglesia_id || null

  const [usuarios, setUsuarios] = useState([])
  const [iglesias, setIglesias] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [okMsg, setOkMsg] = useState('')
  const [pagina, setPagina] = useState(1)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [form, setForm] = useState({
    rol: 'estandar',
    iglesia_id: '',
    modulos_permitidos: [],
    tipo_estandar: 'maestro',
  })

  const cargarIglesias = async () => {
    if (!esSuperAdmin) return
    const { data, error } = await supabase
      .from('iglesias')
      .select('id, nombre')
      .order('nombre', { ascending: true })
    if (!error) {
      setIglesias(data || [])
    }
  }

  const cargarUsuarios = async () => {
    setLoading(true)
    setErrorMsg('')
    const { data, error } = await supabase.rpc('obtener_usuarios_app')
    if (error) {
      setErrorMsg('Error al cargar usuarios: ' + error.message)
      setUsuarios([])
    } else {
      setUsuarios(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    cargarIglesias()
    cargarUsuarios()
  }, [esSuperAdmin])

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return usuarios
    return usuarios.filter(
      (u) =>
        (u.email || '').toLowerCase().includes(q) ||
        (u.rol || '').toLowerCase().includes(q) ||
        (u.iglesia_nombre || '').toLowerCase().includes(q)
    )
  }, [usuarios, busqueda])

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const paginaSegura = Math.min(pagina, totalPaginas)
  const paginados = filtrados.slice(
    (paginaSegura - 1) * POR_PAGINA,
    paginaSegura * POR_PAGINA
  )

  const abrirEditar = (u) => {
    setErrorMsg('')
    setOkMsg('')
    setEditando(u)
    const rolNormalizado = normalizarRol(u.rol)
    const rolSeguro = !esSuperAdmin && rolNormalizado === 'super_admin' ? 'admin' : rolNormalizado

    setForm({
      rol: rolSeguro,
      iglesia_id: u.iglesia_id || miIglesiaId || '',
      modulos_permitidos: normalizarModulos(u.modulos_permitidos),
      tipo_estandar: u.tipo_estandar || 'maestro',
    })
    setModalAbierto(true)
  }

  const toggleModulo = (moduloId) => {
    setForm((prev) => {
      const yaTiene = prev.modulos_permitidos.includes(moduloId)
      return {
        ...prev,
        modulos_permitidos: yaTiene
          ? prev.modulos_permitidos.filter((m) => m !== moduloId)
          : [...prev.modulos_permitidos, moduloId],
      }
    })
  }

  const guardarCambios = async (e) => {
    e.preventDefault()
    if (!editando) return
    setGuardando(true)
    setErrorMsg('')
    setOkMsg('')

    const rolFinal = !esSuperAdmin && form.rol === 'super_admin' ? 'admin' : form.rol
    const modulosFinal =
      rolFinal === 'privilegiado' || rolFinal === 'cliente'
        ? normalizarModulos(form.modulos_permitidos)
        : rolFinal === 'estandar'
        ? ['asistencia']
        : []

    const { error } = await supabase.rpc('actualizar_rol_usuario', {
      p_user_id: editando.id,
      p_rol: rolFinal,
      p_iglesia_id: esSuperAdmin ? form.iglesia_id || null : miIglesiaId,
      p_modulos_permitidos: modulosFinal,
      p_tipo_estandar: rolFinal === 'estandar' ? form.tipo_estandar : 'maestro',
    })

    setGuardando(false)
    if (error) {
      setErrorMsg('Error al actualizar: ' + error.message)
    } else {
      setModalAbierto(false)
      setOkMsg(
        `Privilegios actualizados para ${editando.email}. El usuario debe cerrar sesión y volver a entrar para aplicar los cambios.`
      )
      await cargarUsuarios()
    }
  }

  const requiereModulos = form.rol === 'privilegiado' || form.rol === 'cliente'

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <ShieldCheck className="text-indigo-600" size={26} />
            Usuarios y Privilegios
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {filtrados.length}{' '}
            {filtrados.length === 1 ? 'usuario registrado' : 'usuarios registrados'}
          </p>
        </div>

        <button
          type="button"
          onClick={cargarUsuarios}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium px-4 py-2.5 rounded-lg transition shadow-sm disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value)
            setPagina(1)
          }}
          placeholder="Buscar por correo, rol o iglesia..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
        />
      </div>

      {errorMsg && !modalAbierto && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      {okMsg && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-start justify-between gap-3">
          <span>{okMsg}</span>
          <button
            type="button"
            onClick={() => setOkMsg('')}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Cerrar aviso"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-sm">Cargando usuarios...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            No se encontraron usuarios.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Correo</th>
                    <th className="py-3 px-4">Rol</th>
                    <th className="py-3 px-4">Alcance / Módulos</th>
                    {esSuperAdmin && <th className="py-3 px-4">Iglesia</th>}
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginados.map((u) => {
                    const badge = ETIQUETAS_ROL[u.rol] || {
                      label: u.rol || 'Sin rol',
                      cls: 'bg-slate-100 text-slate-600',
                    }
                    const mods = normalizarModulos(u.modulos_permitidos)
                    return (
                      <tr key={u.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 font-medium text-slate-800">{u.email}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 text-xs">
                          {u.rol === 'super_admin' ||
                          u.rol === 'admin' ||
                          u.rol === 'admin_iglesia'
                            ? 'Todos los módulos'
                            : u.rol === 'estandar' || u.rol === 'maestro'
                            ? u.tipo_estandar === 'ujier'
                              ? 'Asistencia (Capilla / Eventos)'
                              : 'Asistencia (Su clase)'
                            : mods.length > 0
                            ? mods.join(', ')
                            : 'Ninguno asignado'}
                        </td>
                        {esSuperAdmin && (
                          <td className="py-3 px-4 text-slate-600">
                            {u.iglesia_nombre || (
                              <span className="text-slate-400 italic">Sin asignar</span>
                            )}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => abrirEditar(u)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                            title="Editar privilegios"
                          >
                            <Pencil size={16} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <Paginacion
              pagina={paginaSegura}
              totalPaginas={totalPaginas}
              totalItems={filtrados.length}
              porPagina={POR_PAGINA}
              onChange={setPagina}
            />
          </>
        )}
      </div>

      {modalAbierto && editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Editar Privilegios</h2>
                <p className="text-xs text-slate-500">{editando.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarCambios} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Rol</label>
                <select
                  value={form.rol}
                  onChange={(e) => setForm({ ...form, rol: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {esSuperAdmin && (
                    <option value="super_admin">Super Admin (Control completo)</option>
                  )}
                  <option value="admin">Admin (Control de su iglesia)</option>
                  <option value="privilegiado">Privilegiado (CRUD en módulos asignados)</option>
                  <option value="estandar">Estándar (Maestro o Ujier — Asistencia)</option>
                  <option value="cliente">Cliente (Solo consultas en módulos asignados)</option>
                </select>
              </div>

              {form.rol === 'estandar' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Tipo de formulario de asistencia
                  </label>
                  <select
                    value={form.tipo_estandar}
                    onChange={(e) => setForm({ ...form, tipo_estandar: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="maestro">Maestro (Formulario de su clase)</option>
                    <option value="ujier">Ujier (Formulario de capilla / eventos)</option>
                  </select>
                </div>
              )}

              {requiereModulos && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Módulos asignados
                  </label>
                  <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50">
                    {MODULOS_DISPONIBLES.map((mod) => (
                      <label
                        key={mod.id}
                        className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={form.modulos_permitidos.includes(mod.id)}
                          onChange={() => toggleModulo(mod.id)}
                          className="w-4 h-4 text-indigo-600 rounded"
                        />
                        <span>{mod.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {esSuperAdmin && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Iglesia asignada
                  </label>
                  <select
                    value={form.iglesia_id}
                    onChange={(e) => setForm({ ...form, iglesia_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Sin iglesia específica</option>
                    {iglesias.map((ig) => (
                      <option key={ig.id} value={ig.id}>
                        {ig.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
                >
                  {guardando ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}