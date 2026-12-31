import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  Calendar,
  Users,
  Sparkles,
  HandHeart,
  BookOpen,
  GraduationCap,
  Download,
  Filter,
} from 'lucide-react'

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export default function Dashboard({
  user,
  iglesiaId: iglesiaIdUsuario,
  rol,
  soloLectura = false,
  puedeVer,
  onIrA,
}) {
  const esSuperAdmin = rol === 'super_admin'

  const [iglesias, setIglesias] = useState([])
  const [busquedaIglesia, setBusquedaIglesia] = useState('')
  const [iglesiaFiltro, setIglesiaFiltro] = useState(
    esSuperAdmin ? '' : iglesiaIdUsuario || ''
  )

  const anioActual = new Date().getFullYear()
  const [anioSeleccionado, setAnioSeleccionado] = useState(anioActual)
  const [anioComparar, setAnioComparar] = useState(anioActual - 1)
  const [rangoPeriodo, setRangoPeriodo] = useState('todo') // 'todo' | 'sem1' | 'sem2'

  const [loading, setLoading] = useState(true)
  const [cultos, setCultos] = useState([])
  const [miembros, setMiembros] = useState([])
  const [ministerios, setMinisterios] = useState([])
  const [servidores, setServidores] = useState([])
  const [clases, setClases] = useState([])
  const [cursosFL, setCursosFL] = useState([])
  const [inscripcionesFL, setInscripcionesFL] = useState([])

  // Cargar catálogo de iglesias para filtro (si es super_admin)
  useEffect(() => {
    let active = true
    async function cargarIglesias() {
      if (!esSuperAdmin) {
        setIglesiaFiltro(iglesiaIdUsuario || '')
        return
      }
      const { data } = await supabase
        .from('iglesias')
        .select('id, nombre')
        .order('nombre')
      if (active) {
        setIglesias(data || [])
      }
    }
    cargarIglesias()
    return () => {
      active = false
    }
  }, [esSuperAdmin, iglesiaIdUsuario])

  // Cargar datos de módulos respetando el filtro de iglesia
  useEffect(() => {
    let active = true

    async function cargarDatos() {
      setLoading(true)
      const filtroId = esSuperAdmin ? iglesiaFiltro : iglesiaIdUsuario

      const aplicarIglesia = (q, col = 'iglesia_id') =>
        filtroId ? q.eq(col, filtroId) : q

      const [
        cultosRes,
        miembrosRes,
        ministeriosRes,
        servidoresRes,
        clasesRes,
        cursosRes,
        inscripcionesRes,
      ] = await Promise.all([
        aplicarIglesia(supabase.from('cultos_asistencia').select('*')),
        aplicarIglesia(
          supabase.from('miembros').select('id, iglesia_id, clase_id, activo')
        ),
        aplicarIglesia(
          supabase.from('ministerios').select('id, iglesia_id, activo')
        ),
        aplicarIglesia(
          supabase.from('ministerio_miembros').select('id, iglesia_id, miembro_id')
        ),
        aplicarIglesia(supabase.from('clases').select('id, iglesia_id, activo')),
        filtroId
          ? supabase
              .from('fuente_luz_cursos')
              .select('id, iglesia_id')
              .or(`iglesia_id.eq.${filtroId},iglesia_id.is.null`)
          : supabase.from('fuente_luz_cursos').select('id, iglesia_id'),
        aplicarIglesia(
          supabase
            .from('fuente_luz_inscripciones')
            .select('id, iglesia_id, miembro_id')
        ),
      ])

      if (!active) return

      setCultos(cultosRes.data || [])
      setMiembros(miembrosRes.data || [])
      setMinisterios(ministeriosRes.data || [])
      setServidores(servidoresRes.data || [])
      setClases(clasesRes.data || [])
      setCursosFL(cursosRes.data || [])
      setInscripcionesFL(inscripcionesRes.data || [])
      setLoading(false)
    }

    cargarDatos()
    return () => {
      active = false
    }
  }, [esSuperAdmin, iglesiaFiltro, iglesiaIdUsuario])

  const iglesiasFiltradas = useMemo(() => {
    const q = busquedaIglesia.trim().toLowerCase()
    if (!q) return iglesias
    return iglesias.filter((i) => (i.nombre || '').toLowerCase().includes(q))
  }, [iglesias, busquedaIglesia])

  const metricas = useMemo(() => {
    const anioNum = Number(anioSeleccionado) || anioActual
    const compNum = Number(anioComparar) || anioNum - 1

    const pasaPeriodo = (fechaStr) => {
      if (!fechaStr) return false
      const d = new Date(`${fechaStr}T00:00:00`)
      const mes = d.getMonth() + 1
      if (rangoPeriodo === 'sem1') return mes >= 1 && mes <= 6
      if (rangoPeriodo === 'sem2') return mes >= 7 && mes <= 12
      return true
    }

    const totalFila = (f) =>
      (Number(f.varones) || 0) +
      (Number(f.mujeres) || 0) +
      (Number(f.ninos) || 0)

    const cultosAnio = cultos.filter((c) => {
      if (!c.fecha) return false
      const y = new Date(`${c.fecha}T00:00:00`).getFullYear()
      return y === anioNum && pasaPeriodo(c.fecha)
    })

    const cultosComp = cultos.filter((c) => {
      if (!c.fecha) return false
      const y = new Date(`${c.fecha}T00:00:00`).getFullYear()
      return y === compNum && pasaPeriodo(c.fecha)
    })

    const asistenciaAnio = cultosAnio.reduce((acc, f) => acc + totalFila(f), 0)
    const asistenciaComp = cultosComp.reduce((acc, f) => acc + totalFila(f), 0)

    const hombres = cultosAnio.reduce((acc, f) => acc + (Number(f.varones) || 0), 0)
    const mujeres = cultosAnio.reduce((acc, f) => acc + (Number(f.mujeres) || 0), 0)
    const ninos = cultosAnio.reduce((acc, f) => acc + (Number(f.ninos) || 0), 0)

    const salvos = cultosAnio.reduce((acc, f) => acc + (Number(f.salvos) || 0), 0)
    const bautismos = cultosAnio.reduce((acc, f) => acc + (Number(f.bautismos) || 0), 0)

    const promedio =
      cultosAnio.length > 0
        ? (asistenciaAnio / cultosAnio.length).toFixed(1)
        : '0.0'

    const serieAnio = Array(12).fill(0)
    const serieComp = Array(12).fill(0)

    cultos.forEach((f) => {
      if (!f.fecha) return
      const d = new Date(`${f.fecha}T00:00:00`)
      const y = d.getFullYear()
      const m = d.getMonth()
      if (y === anioNum) serieAnio[m] += totalFila(f)
      if (y === compNum) serieComp[m] += totalFila(f)
    })

    const maxSerie = Math.max(1, ...serieAnio, ...serieComp)

    const miembrosActivos = miembros.filter((m) => m.activo !== false).length
    const servidoresUnicos = new Set(servidores.map((s) => s.miembro_id)).size
    const miembrosEnClases = miembros.filter((m) => Boolean(m.clase_id)).length
    const alumnosUnicos = new Set(inscripcionesFL.map((i) => i.miembro_id)).size

    return {
      anioNum,
      compNum,
      asistenciaAnio,
      asistenciaComp,
      registrosCount: cultosAnio.length,
      promedio,
      hombres,
      mujeres,
      ninos,
      salvos,
      bautismos,
      alcance: salvos + bautismos,
      miembrosActivos,
      servidoresUnicos,
      totalMinisterios: ministerios.length,
      totalClases: clases.length,
      miembrosEnClases,
      totalCursosFL: cursosFL.length,
      alumnosUnicos,
      serieAnio,
      serieComp,
      maxSerie,
    }
  }, [
    cultos,
    miembros,
    ministerios,
    servidores,
    clases,
    cursosFL,
    inscripcionesFL,
    anioSeleccionado,
    anioComparar,
    rangoPeriodo,
    anioActual,
  ])

  const exportarCSV = () => {
    const filas = [
      ['Metrica', 'Valor'],
      [`Asistencia (${metricas.anioNum})`, metricas.asistenciaAnio],
      [`Acumulado Anual (${metricas.anioNum})`, metricas.asistenciaAnio],
      [`Comparativa (${metricas.compNum})`, metricas.asistenciaComp],
      [`Miembros Activos (${metricas.anioNum})`, metricas.miembrosActivos],
      [`Alcance (${metricas.anioNum})`, metricas.alcance],
      ['Total Ministerios', metricas.totalMinisterios],
      ['Total Servidores', metricas.servidoresUnicos],
      ['Total Clases', metricas.totalClases],
      ['Total Miembros en Clases', metricas.miembrosEnClases],
      ['Total Cursos Fuente de Luz', metricas.totalCursosFL],
      ['Total Alumnos Fuente de Luz', metricas.alumnosUnicos],
    ]
    const csv = filas.map((r) => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dashboard_appavance_${metricas.anioNum}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const verModulo = (tab) => {
    if (typeof onIrA === 'function') onIrA(tab)
  }

  const puedeVerModulo = (modulo) =>
    typeof puedeVer === 'function' ? puedeVer(modulo) : true

  const aniosDisponibles = [anioActual, anioActual - 1, anioActual - 2, anioActual - 3]

  return (
    <div className="space-y-6">
      {/* Encabezado y filtros */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Sesión: <span className="font-medium text-slate-700">{user?.email}</span>
            {soloLectura && (
              <span className="ml-2 text-xs text-amber-600">(Solo lectura)</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs text-slate-500 mr-1">
            <Filter size={14} /> Filtros:
          </span>

          {esSuperAdmin && (
            <>
              <input
                type="text"
                placeholder="Buscar iglesia..."
                value={busquedaIglesia}
                onChange={(e) => setBusquedaIglesia(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg w-44"
              />
              <select
                value={iglesiaFiltro}
                onChange={(e) => setIglesiaFiltro(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Todas las iglesias</option>
                {iglesiasFiltradas.map((ig) => (
                  <option key={ig.id} value={ig.id}>
                    {ig.nombre}
                  </option>
                ))}
              </select>
            </>
          )}

          <select
            value={rangoPeriodo}
            onChange={(e) => setRangoPeriodo(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="todo">Todo el año</option>
            <option value="sem1">Ene – Jun</option>
            <option value="sem2">Jul – Dic</option>
          </select>

          <select
            value={anioSeleccionado}
            onChange={(e) => setAnioSeleccionado(Number(e.target.value))}
            className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
          >
            {aniosDisponibles.map((y) => (
              <option key={y} value={y}>
                Año {y}
              </option>
            ))}
          </select>

          <select
            value={anioComparar}
            onChange={(e) => setAnioComparar(Number(e.target.value))}
            className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
          >
            {aniosDisponibles.map((y) => (
              <option key={y} value={y}>
                vs {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportarCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
          >
            <Download size={15} /> CSV
          </button>
        </div>
      </div>

      {/* 4 Tarjetas KPI superiores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>ASISTENCIA ({metricas.anioNum})</span>
            <Calendar size={16} className="text-indigo-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.asistenciaAnio}
          </div>
          <div className="mt-2 text-xs font-medium text-indigo-600">
            Promedio: {metricas.promedio} por registro ({metricas.registrosCount})
          </div>
          <div className="mt-1 text-xs text-slate-500">
            H: {metricas.hombres} · M: {metricas.mujeres} · Niños: {metricas.ninos}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>ACUMULADO ANUAL ({metricas.anioNum})</span>
            <Calendar size={16} className="text-indigo-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.asistenciaAnio}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {metricas.compNum}: {metricas.asistenciaComp}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>MIEMBROS ACTIVOS ({metricas.anioNum})</span>
            <Users size={16} className="text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.miembrosActivos}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Sirviendo en ministerios: {metricas.servidoresUnicos}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>ALCANCE ({metricas.anioNum})</span>
            <Sparkles size={16} className="text-amber-500" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.alcance}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Salvos: {metricas.salvos} · Bautismos: {metricas.bautismos}
          </div>
        </div>
      </div>

      {/* Gráfica mensual comparativa */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Asistencia acumulada por mes (comparativa de 2 años)
            </h2>
            <p className="text-xs text-slate-500">
              Total anual {metricas.anioNum}: {metricas.asistenciaAnio} vs{' '}
              {metricas.compNum}: {metricas.asistenciaComp}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 text-indigo-600">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
              {metricas.anioNum}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-500">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
              {metricas.compNum}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-end h-44 pt-4 border-t border-slate-100">
          {MESES.map((mes, idx) => {
            const hAnio = Math.round((metricas.serieAnio[idx] / metricas.maxSerie) * 100)
            const hComp = Math.round((metricas.serieComp[idx] / metricas.maxSerie) * 100)
            return (
              <div key={mes} className="flex flex-col items-center h-full justify-end">
                <div className="w-full flex items-end justify-center gap-1 flex-1">
                  <div
                    title={`${mes} ${metricas.anioNum}: ${metricas.serieAnio[idx]}`}
                    className="w-2.5 bg-indigo-600 rounded-t transition-all"
                    style={{ height: `${Math.max(hAnio, metricas.serieAnio[idx] ? 6 : 0)}%` }}
                  />
                  <div
                    title={`${mes} ${metricas.compNum}: ${metricas.serieComp[idx]}`}
                    className="w-2.5 bg-sky-400 rounded-t transition-all"
                    style={{ height: `${Math.max(hComp, metricas.serieComp[idx] ? 6 : 0)}%` }}
                  />
                </div>
                <span className="text-[11px] text-slate-500 mt-1.5">{mes}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* 3 Tarjetas inferiores: SOLO TOTALES */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {puedeVerModulo('ministerios') && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
                <HandHeart size={16} />
                <span>Ministerios</span>
              </div>
              <button
                type="button"
                onClick={() => verModulo('ministerios')}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Ver módulo
              </button>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-baseline justify-between">
              <div>
                <p className="text-xs text-slate-500">Total ministerios</p>
                <p className="text-3xl font-bold text-slate-900">
                  {loading ? '—' : metricas.totalMinisterios}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Total servidores</p>
                <p className="text-xl font-semibold text-slate-700">
                  {loading ? '—' : metricas.servidoresUnicos}
                </p>
              </div>
            </div>
          </div>
        )}

        {puedeVerModulo('clases') && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
                <BookOpen size={16} />
                <span>Clases</span>
              </div>
              <button
                type="button"
                onClick={() => verModulo('clases')}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Ver módulo
              </button>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-baseline justify-between">
              <div>
                <p className="text-xs text-slate-500">Total clases</p>
                <p className="text-3xl font-bold text-slate-900">
                  {loading ? '—' : metricas.totalClases}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Total miembros</p>
                <p className="text-xl font-semibold text-slate-700">
                  {loading ? '—' : metricas.miembrosEnClases}
                </p>
              </div>
            </div>
          </div>
        )}

        {puedeVerModulo('fuente_de_luz') && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-700">
                <GraduationCap size={16} />
                <span>Cursos (Fuente de Luz)</span>
              </div>
              <button
                type="button"
                onClick={() => verModulo('fuente_de_luz')}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Ver módulo
              </button>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-baseline justify-between">
              <div>
                <p className="text-xs text-slate-500">Total cursos</p>
                <p className="text-3xl font-bold text-slate-900">
                  {loading ? '—' : metricas.totalCursosFL}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Total alumnos</p>
                <p className="text-xl font-semibold text-slate-700">
                  {loading ? '—' : metricas.alumnosUnicos}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}