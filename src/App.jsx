import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import Login from './Login'
import Iglesias from './Iglesias'
import Miembros from './Miembros'
import Clases from './Clases'
import Ministerios from './Ministerios'
import Asistencia from './Asistencia'
import Usuarios from './Usuarios'
import FuenteDeLuz from './FuenteDeLuz'
import {
  LayoutDashboard,
  Church,
  Users,
  BookOpen,
  HandHeart,
  CalendarCheck,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Flame,
} from 'lucide-react'

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [menuAbierto, setMenuAbierto] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  const cerrarSesion = async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // Ignorar si el token ya no existe en el servidor
    } finally {
      setSession(null)
      setActiveTab('dashboard')
    }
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

  const user = session.user
  const meta = user?.app_metadata || {}

  // Normalización de los 5 roles
  const rawRol = String(meta.rol || 'estandar').toLowerCase()
  const rol =
    rawRol === 'admin_iglesia'
      ? 'admin'
      : rawRol === 'maestro'
      ? 'estandar'
      : rawRol

  const esSuperAdmin = rol === 'super_admin'
  const esAdmin = esSuperAdmin || rol === 'admin'
  const esPrivilegiado = rol === 'privilegiado'
  const esEstandar = rol === 'estandar'
  const esCliente = rol === 'cliente'

  const tipoEstandar = String(meta.tipo_estandar || 'maestro').toLowerCase() // 'maestro' | 'ujier'
  const modulosPermitidos = Array.isArray(meta.modulos_permitidos)
    ? meta.modulos_permitidos
    : []
  const iglesiaId = meta.iglesia_id || null

  // Función central para saber qué módulos puede ver cada usuario
  const puedeVer = (modulo) => {
    if (esAdmin) return true
    if (esEstandar) return modulo === 'asistencia'
    if (esPrivilegiado || esCliente) return modulosPermitidos.includes(modulo)
    return false
  }

  const etiquetaRol = esSuperAdmin
    ? 'Super Admin'
    : rol === 'admin'
    ? 'Admin Iglesia'
    : esPrivilegiado
    ? 'Privilegiado'
    : esCliente
    ? 'Cliente (Solo lectura)'
    : tipoEstandar === 'ujier'
    ? 'Estándar (Ujier)'
    : 'Estándar (Maestro)'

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

      {/* Menú lateral: desplegable en móvil, fijo en escritorio */}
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

          {esAdmin && (
            <button onClick={() => irA('usuarios')} className={navItemClass('usuarios')}>
              <ShieldCheck size={18} />
              Usuarios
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
            <button onClick={() => irA('ministerios')} className={navItemClass('ministerios')}>
              <HandHeart size={18} />
              Ministerios
            </button>
          )}

          {puedeVer('fuente_luz') && (
            <button onClick={() => irA('fuente_luz')} className={navItemClass('fuente_luz')}>
              <Flame size={18} />
              Fuente de Luz
            </button>
          )}

          {puedeVer('asistencia') && (
            <button onClick={() => irA('asistencia')} className={navItemClass('asistencia')}>
              <CalendarCheck size={18} />
              Asistencia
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
              Sesión iniciada como <span className="font-medium text-slate-700">{user.email}</span>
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
                  <p className="text-xs font-mono text-slate-700 mt-2 break-all">{iglesiaId}</p>
                </div>
              )}

              {(esPrivilegiado || esCliente) && (
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                  <p className="text-xs text-slate-500 uppercase font-semibold">
                    Módulos asignados
                  </p>
                  <p className="text-sm font-medium text-slate-700 mt-2">
                    {modulosPermitidos.length > 0
                      ? modulosPermitidos.join(', ')
                      : 'Ninguno asignado'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'iglesias' && esSuperAdmin && <Iglesias />}
        {activeTab === 'usuarios' && esAdmin && <Usuarios user={user} />}
        {activeTab === 'miembros' && puedeVer('miembros') && (
          <Miembros user={user} soloLectura={esCliente} />
        )}
        {activeTab === 'clases' && puedeVer('clases') && (
          <Clases user={user} soloLectura={esCliente} />
        )}
        {activeTab === 'ministerios' && puedeVer('ministerios') && (
          <Ministerios user={user} soloLectura={esCliente} />
        )}
        {activeTab === 'fuente_luz' && puedeVer('fuente_luz') && (
          <FuenteDeLuz user={user} soloLectura={esCliente} />
        )}
        {activeTab === 'asistencia' && puedeVer('asistencia') && (
          <Asistencia
            iglesiaId={iglesiaId}
            userRol={rol}
            userId={user.id}
            tipoEstandar={tipoEstandar}
            soloLectura={esCliente}
          />
        )}
      </main>
    </div>
  )
}