import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import Login from './Login'
import Iglesias from './Iglesias'
import Miembros from './Miembros'
import Clases from './Clases'
import Ministerios from './Ministerios'
import Asistencia from './Asistencia'
import FuenteDeLuz from './FuenteDeLuz'
import {
  LayoutDashboard,
  Church,
  Users,
  BookOpen,
  HandHeart,
  CalendarCheck,
  Sparkles,
  LogOut,
  Menu,
  X,
} from 'lucide-react'

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [menuAbierto, setMenuAbierto] = useState(false)

  // Estado para recuperación de contraseña
  const [modoRecuperacion, setModoRecuperacion] = useState(false)
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [guardandoPassword, setGuardandoPassword] = useState(false)
  const [errorPassword, setErrorPassword] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)

      if (event === 'PASSWORD_RECOVERY') {
        setModoRecuperacion(true)
        setErrorPassword('')
        if (window.location.hash) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          )
        }
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const manejarCambioPassword = async (e) => {
    e.preventDefault()
    setErrorPassword('')

    if (nuevaPassword.length < 6) {
      setErrorPassword('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (nuevaPassword !== confirmarPassword) {
      setErrorPassword('Las contraseñas no coinciden.')
      return
    }

    setGuardandoPassword(true)
    const { error } = await supabase.auth.updateUser({ password: nuevaPassword })
    setGuardandoPassword(false)

    if (error) {
      setErrorPassword('No se pudo actualizar: ' + error.message)
      return
    }

    setModoRecuperacion(false)
    setNuevaPassword('')
    setConfirmarPassword('')
    await supabase.auth.signOut()
    alert('Contraseña actualizada. Inicia sesión nuevamente.')
  }

  const cerrarSesion = async () => {
    setModoRecuperacion(false)
    await supabase.auth.signOut()
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        Cargando APPAVANCE...
      </div>
    )
  }

  if (!session) {
    return <Login />
  }

  // Bloquea el acceso directo al panel mientras se completa el restablecimiento
  if (modoRecuperacion) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={manejarCambioPassword}
          className="bg-white w-full max-w-md p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
        >
          <h1 className="text-xl font-bold text-slate-800">Restablecer contraseña</h1>
          <p className="text-sm text-slate-500">
            Cuenta:{' '}
            <span className="font-medium text-slate-700">{session.user?.email}</span>
          </p>

          {errorPassword && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {errorPassword}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Nueva contraseña
            </label>
            <input
              type="password"
              required
              value={nuevaPassword}
              onChange={(e) => setNuevaPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Confirmar contraseña
            </label>
            <input
              type="password"
              required
              value={confirmarPassword}
              onChange={(e) => setConfirmarPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={guardandoPassword}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition disabled:opacity-50"
          >
            {guardandoPassword ? 'Guardando...' : 'Guardar nueva contraseña'}
          </button>

          <button
            type="button"
            onClick={cerrarSesion}
            className="w-full py-2 rounded-lg text-sm text-slate-500 hover:bg-slate-100 transition"
          >
            Cancelar y cerrar sesión
          </button>
        </form>
      </div>
    )
  }

  const user = session.user
  const meta = user?.app_metadata || {}
  const rol = meta.rol || 'estandar'
  const modulosPermitidos = Array.isArray(meta.modulos_permitidos)
    ? meta.modulos_permitidos
    : null
  const tipoEstandar = meta.tipo_estandar || null
  const iglesiaId = meta.iglesia_id || null

  const esSuperAdmin = rol === 'super_admin'
  const esAdmin = rol === 'admin' || rol === 'admin_iglesia'
  const esPrivilegiado = rol === 'privilegiado'
  const esCliente = rol === 'cliente'
  const soloLectura = esCliente

  const etiquetaRol =
    rol === 'super_admin'
      ? 'Super Admin'
      : esAdmin
      ? 'Admin Iglesia'
      : esPrivilegiado
      ? 'Privilegiado'
      : esCliente
      ? 'Cliente'
      : 'Estándar'

  const puedeVer = (modulo) => {
    if (esSuperAdmin || esAdmin || esCliente) return true
    if (Array.isArray(modulosPermitidos)) {
      return modulosPermitidos.includes(modulo)
    }
    return true
  }

  const irA = (tab) => {
    setActiveTab(tab)
    setMenuAbierto(false)
  }

  const navItemClass = (tab) =>
    `w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition ${
      activeTab === tab
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Barra superior solo para móvil */}
      <header className="md:hidden flex items-center justify-between bg-slate-900 text-white px-4 py-3 sticky top-0 z-40 shadow-sm">
        <span className="font-bold text-lg tracking-tight">APPAVANCE</span>
        <button
          onClick={() => setMenuAbierto(!menuAbierto)}
          className="p-1.5 rounded-lg hover:bg-slate-800 transition"
          aria-label="Abrir menú"
        >
          {menuAbierto ? <X size={24} /> : <Menu size={24} />}
        </button>
      </header>

      {/* Fondo oscuro al abrir el menú en móvil */}
      {menuAbierto && (
        <div
          onClick={() => setMenuAbierto(false)}
          className="fixed inset-0 bg-slate-900/50 z-40 md:hidden"
        />
      )}

      {/* Menú lateral */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white flex flex-col transform transition-transform duration-200 ease-in-out md:static md:translate-x-0 ${
          menuAbierto ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">APPAVANCE</h1>
            <p className="text-xs text-slate-400 mt-1">{etiquetaRol}</p>
          </div>
          <button
            onClick={() => setMenuAbierto(false)}
            className="md:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Cerrar menú"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          <button onClick={() => irA('dashboard')} className={navItemClass('dashboard')}>
            <LayoutDashboard size={18} />
            Inicio
          </button>

          {esSuperAdmin && (
            <button onClick={() => irA('iglesias')} className={navItemClass('iglesias')}>
              <Church size={18} />
              Iglesias
            </button>
          )}

          {puedeVer('miembros') && (
            <button onClick={() => irA('miembros')} className={navItemClass('miembros')}>
              <Users size={18} />
              Miembros
            </button>
          )}

          {puedeVer('clases') && (
            <button onClick={() => irA('clases')} className={navItemClass('clases')}>
              <BookOpen size={18} />
              Clases
            </button>
          )}

          {puedeVer('ministerios') && (
            <button
              onClick={() => irA('ministerios')}
              className={navItemClass('ministerios')}
            >
              <HandHeart size={18} />
              Ministerios
            </button>
          )}

          {puedeVer('asistencia') && (
            <button
              onClick={() => irA('asistencia')}
              className={navItemClass('asistencia')}
            >
              <CalendarCheck size={18} />
              Asistencia
            </button>
          )}

          {puedeVer('fuente_de_luz') && (
            <button
              onClick={() => irA('fuente_de_luz')}
              className={navItemClass('fuente_de_luz')}
            >
              <Sparkles size={18} />
              Fuente de Luz
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <p className="text-xs text-slate-400 truncate mb-3 px-2">{user.email}</p>
          <button
            onClick={cerrarSesion}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/10 transition"
          >
            <LogOut size={18} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="flex-1 w-full min-w-0 p-4 md:p-8 overflow-y-auto">
        {activeTab === 'dashboard' && (
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Bienvenido a APPAVANCE</h1>
            <p className="text-sm text-slate-500 mt-1">
              Sesión iniciada como{' '}
              <span className="font-medium text-slate-700">{user.email}</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500 uppercase font-semibold">Rol actual</p>
                <p className="text-lg font-bold text-indigo-600 mt-2">{etiquetaRol}</p>
              </div>

              {iglesiaId && (
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                  <p className="text-xs text-slate-500 uppercase font-semibold">
                    ID de Iglesia (JWT)
                  </p>
                  <p className="text-xs font-mono text-slate-700 mt-2 break-all">
                    {iglesiaId}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'iglesias' && esSuperAdmin && <Iglesias />}
        {activeTab === 'miembros' && puedeVer('miembros') && (
          <Miembros user={user} soloLectura={soloLectura} />
        )}
        {activeTab === 'clases' && puedeVer('clases') && (
          <Clases user={user} soloLectura={soloLectura} />
        )}
        {activeTab === 'ministerios' && puedeVer('ministerios') && (
          <Ministerios user={user} soloLectura={soloLectura} />
        )}
        {activeTab === 'asistencia' && puedeVer('asistencia') && (
          <Asistencia
            iglesiaId={iglesiaId}
            userRol={rol}
            userId={user.id}
            soloLectura={soloLectura}
            tipoEstandar={tipoEstandar}
          />
        )}
        {activeTab === 'fuente_de_luz' && puedeVer('fuente_de_luz') && (
          <FuenteDeLuz
            user={user}
            iglesiaId={iglesiaId}
            rol={rol}
            soloLectura={soloLectura}
          />
        )}
      </main>
    </div>
  )
}