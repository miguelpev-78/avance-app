import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  Church,
  Users,
  BookOpen,
  HandHeart,
  CalendarCheck,
  Sparkles,
  Download,
  Filter,
} from 'lucide-react'

const COLORES_SERIE = {
  primario: '#4F46E5',
  secundario: '#0F172A',
  acentoLuz: '#D97706',
  exito: '#059669',
  info: '#0284C7',
}

export default function Dashboard({
  user,
  iglesiaId,
  rol,
  soloLectura = false,
  puedeVer = () => true,
  onIrA = () => {},
}) {
  const esSuperAdmin = rol === 'super_admin'

  const [iglesias, setIglesias] = useState([])
  const [iglesiaSeleccionada, setIglesiaSeleccionada] = useState(
    esSuperAdmin ? 'todas' : iglesiaId || ''
  )
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const [resumen, setResumen] = useState({
    miembrosActivos: 0,
    miembrosSirviendo: 0,
    clasesCount: 0,
    ministeriosCount: 0,
    cultosRegistros: [],
    sesionesClase: [],
    alumnosFuenteLuz: 0,
  })

  useEffect(() => {
    if (!esSuperAdmin) {
      setIglesiaSeleccionada(iglesiaId || '')
      return
    }
    supabase
      .from('iglesias')
      .select('id, nombre')
      .order('nombre', { ascending: true })
      .then(({ data }) => setIglesias(data || []))
  }, [esSuperAdmin, iglesiaId])

  useEffect(() => {
    const cargarMetricas = async () => {
      setLoading(true)
      setErrorMsg('')

      const inicioAnio = `${anio}-01-01`
      const finAnio = `${anio}-12-31`
      const filtrarIglesia =
        esSuperAdmin && iglesiaSeleccionada === 'todas'
          ? null
          : iglesiaSeleccionada || iglesiaId

      if (!esSuperAdmin && !filtrarIglesia) {
        setLoading(false)
        return
      }

      const aplicarFiltroIglesia = (query) =>
        filtrarIglesia ? query.eq('iglesia_id', filtrarIglesia) : query

      const [
        resMiembros,
        resEquipo,
        resClases,
        resMinisterios,
        resCultos,
        resSesiones,
        resCursos,
      ] = await Promise.all([
        aplicarFiltroIglesia(
          supabase.from('miembros').select('id, activo, genero')
        ),
        aplicarFiltroIglesia(
          supabase.from('ministerio_miembros').select('miembro_id')
        ),
        aplicarFiltroIglesia(supabase.from('clases').select('id, nombre')),
        aplicarFiltroIglesia(supabase.from('ministerios').select('id')),
        aplicarFiltroIglesia(
          supabase
            .from('cultos_asistencia')
            .select(
              'fecha, servicio, servicio_otro, varones, mujeres, ninos, invitados_varones, invitados_mujeres, salvos, bautismos'
            )
            .gte('fecha', inicioAnio)
            .lte('fecha', finAnio)
        ),
        aplicarFiltroIglesia(
          supabase
            .from('sesiones_lista')
            .select('id, fecha, tipo, clase_id, titulo, invitados_varones, invitados_mujeres')
            .gte('fecha', inicioAnio)
            .lte('fecha', finAnio)
        ),
        aplicarFiltroIglesia(
          supabase.from('miembro_cursos').select('id, estado')
        ),
      ])

      const primerError = [
        resMiembros.error,
        resEquipo.error,
        resClases.error,
        resMinisterios.error,
        resCultos.error,
        resSesiones.error,
        resCursos.error,
      ].find(Boolean)

      if (primerError) {
        setErrorMsg('Error al cargar métricas: ' + primerError.message)
      }

      const miembrosActivosArr = (resMiembros.data || []).filter((m) => m.activo !== false)
      const miembrosSirviendoSet = new Set(
        (resEquipo.data || []).map((e) => e.miembro_id)
      )

      setResumen({
        miembrosActivos: miembrosActivosArr.length,
        miembrosSirviendo: miembrosSirviendoSet.size,
        clasesCount: (resClases.data || []).length,
        ministeriosCount: (resMinisterios.data || []).length,
        cultosRegistros: resCultos.data || [],
        sesionesClase: resSesiones.data || [],
        alumnosFuenteLuz: (resCursos.data || []).length,
      })
      setLoading(false)
    }

    cargarMetricas()
  }, [anio, iglesiaSeleccionada, iglesiaId, esSuperAdmin])

  const metricas = useMemo(() => {
    const porServicio = new Map()
    let totalVarones = 0
    let totalMujeres = 0
    let totalNinos = 0
    let totalInvitados = 0
    let totalSalvos = 0
    let totalBautismos = 0

    for (const r of resumen.cultosRegistros) {
      const nombre =
        r.servicio === 'Otros' && r.servicio_otro ? r.servicio_otro : r.servicio
      const varones = Number(r.varones || 0)
      const mujeres = Number(r.mujeres || 0)
      const ninos = Number(r.ninos || 0)
      const invV = Number(r.invitados_varones || 0)
      const invM = Number(r.invitados_mujeres || 0)
      const totalFila = varones + mujeres + ninos + invV + invM

      totalVarones += varones + invV
      totalMujeres += mujeres + invM
      totalNinos += ninos
      totalInvitados += invV + invM
      totalSalvos += Number(r.salvos || 0)
      totalBautismos += Number(r.bautismos || 0)

      const prev = porServicio.get(nombre) || {
        servicio: nombre,
        registros: 0,
        total: 0,
      }
      prev.registros += 1
      prev.total += totalFila
      porServicio.set(nombre, prev)
    }

    const totalGeneralCultos = Array.from(porServicio.values()).reduce(
      (acc, item) => acc + item.total,
      0
    )

    const porClase = new Map()
    for (const s of resumen.sesionesClase) {
      if (s.tipo !== 'clase') continue
      const clave = s.titulo || 'Clase sin nombre'
      const inv = Number(s.invitados_varones || 0) + Number(s.invitados_mujeres || 0)
      const prev = porClase.get(clave) || { clase: clave, sesiones: 0, invitados: 0 }
      prev.sesiones += 1
      prev.invitados += inv
      porClase.set(clave, prev)
    }

    return {
      totalGeneralCultos,
      totalVarones,
      totalMujeres,
      totalNinos,
      totalInvitados,
      totalSalvos,
      totalBautismos,
      servicios: Array.from(porServicio.values()).sort((a, b) => b.total - a.total),
      clases: Array.from(porClase.values()).sort((a, b) => b.sesiones - a.sesiones),
    }
  }, [resumen])

  const exportarResumenCSV = () => {
    const filas = [
      ['Servicio / Evento', 'Registros', 'Total acumulado', 'Promedio por registro'],
      ...metricas.servicios.map((s) => [
        s.servicio,
        s.registros,
        s.total,
        s.registros ? (s.total / s.registros).toFixed(1) : '0.0',
      ]),
    ]
    const csv = filas
      .map((row) => row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `dashboard-asistencia-${anio}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {/* Encabezado y filtros */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sesión: <span className="font-medium text-slate-700">{user?.email}</span>
            {soloLectura && (
              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-slate-200 text-slate-700">
                Solo consulta
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 mr-1">
            <Filter size={14} />
            Filtros:
          </div>

          {esSuperAdmin && (
            <select
              value={iglesiaSeleccionada}
              onChange={(e) => setIglesiaSeleccionada(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700"
            >
              <option value="todas">Todas las iglesias</option>
              {iglesias.map((ig) => (
                <option key={ig.id} value={ig.id}>
                  {ig.nombre}
                </option>
              ))}
            </select>
          )}

          <select
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value))}
            className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportarResumenCSV}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-lg text-sm font-medium transition"
          >
            <Download size={16} />
            CSV
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      {/* KPIs principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Asistencia acumulada ({anio})</span>
            <CalendarCheck size={18} color={COLORES_SERIE.primario} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : metricas.totalGeneralCultos.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Hombres: {metricas.totalVarones} · Mujeres: {metricas.totalMujeres} · Niños:{' '}
            {metricas.totalNinos}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Miembros activos</span>
            <Users size={18} color={COLORES_SERIE.exito} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : resumen.miembrosActivos.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Sirviendo en ministerios: {resumen.miembrosSirviendo}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Clases / Ministerios</span>
            <BookOpen size={18} color={COLORES_SERIE.info} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : `${resumen.clasesCount} / ${resumen.ministeriosCount}`}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Sesiones de clase en {anio}: {metricas.clases.reduce((a, b) => a + b.sesiones, 0)}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Alcance y Fuente de Luz</span>
            <Sparkles size={18} color={COLORES_SERIE.acentoLuz} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : metricas.totalSalvos + metricas.totalBautismos}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Salvos: {metricas.totalSalvos} · Bautismos: {metricas.totalBautismos} · Cursos:{' '}
            {resumen.alumnosFuenteLuz}
          </p>
        </div>
      </div>

      {/* Desgloses por culto/evento y por clase */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">Desglose por culto o evento</h2>
            <span className="text-xs text-slate-400">Invitados: {metricas.totalInvitados}</span>
          </div>
          <div className="divide-y divide-slate-100">
            {metricas.servicios.length === 0 ? (
              <p className="p-5 text-sm text-slate-400">
                Sin registros de cultos en {anio}.
              </p>
            ) : (
              metricas.servicios.map((item) => {
                const pct = metricas.totalGeneralCultos
                  ? Math.round((item.total / metricas.totalGeneralCultos) * 100)
                  : 0
                return (
                  <div key={item.servicio} className="px-5 py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{item.servicio}</span>
                      <span className="text-slate-600 font-semibold">
                        {item.total.toLocaleString()}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          ({item.registros} reg.)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">Actividad por clase</h2>
            <span className="text-xs text-slate-400">Sesiones registradas</span>
          </div>
          <div className="divide-y divide-slate-100">
            {metricas.clases.length === 0 ? (
              <p className="p-5 text-sm text-slate-400">
                Sin sesiones de clase en {anio}.
              </p>
            ) : (
              metricas.clases.map((c) => (
                <div
                  key={c.clase}
                  className="px-5 py-3.5 flex items-center justify-between text-sm"
                >
                  <span className="font-medium text-slate-700">{c.clase}</span>
                  <span className="text-slate-600">
                    <strong>{c.sesiones}</strong> sesiones · {c.invitados} invitados
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Accesos rápidos */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-3">
          Accesos rápidos
        </h2>
        <div className="flex flex-wrap gap-2">
          {esSuperAdmin && (
            <button
              type="button"
              onClick={() => onIrA('iglesias')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
            >
              <Church size={16} />
              Iglesias
            </button>
          )}
          {puedeVer('miembros') && (
            <button
              type="button"
              onClick={() => onIrA('miembros')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
            >
              <Users size={16} />
              Miembros
            </button>
          )}
          {puedeVer('ministerios') && (
            <button
              type="button"
              onClick={() => onIrA('ministerios')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
            >
              <HandHeart size={16} />
              Ministerios
            </button>
          )}
          {puedeVer('asistencia') && (
            <button
              type="button"
              onClick={() => onIrA('asistencia')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
            >
              <CalendarCheck size={16} />
              Asistencia
            </button>
          )}
          {puedeVer('fuente_de_luz') && (
            <button
              type="button"
              onClick={() => onIrA('fuente_de_luz')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
            >
              <Sparkles size={16} />
              Fuente de Luz
            </button>
          )}
        </div>
      </div>
    </div>
  )
}