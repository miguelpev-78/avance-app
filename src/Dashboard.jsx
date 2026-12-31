import { useEffect, useMemo, useRef, useState } from 'react'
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

function anioDeFecha(valor) {
  if (!valor) return null
  const str = String(valor)
  const fechaNormalizada = str.includes('T') ? str : `${str}T00:00:00`
  const d = new Date(fechaNormalizada)
  return Number.isNaN(d.getTime()) ? null : d.getFullYear()
}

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
  const [dropdownIglesiaAbierto, setDropdownIglesiaAbierto] = useState(false)
  const comboboxIglesiaRef = useRef(null)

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

  // Cerrar combobox de iglesias al hacer clic fuera
  useEffect(() => {
    const cerrarAlClickFuera = (e) => {
      if (
        comboboxIglesiaRef.current &&
        !comboboxIglesiaRef.current.contains(e.target)
      ) {
        setDropdownIglesiaAbierto(false)
      }
    }
    document.addEventListener('mousedown', cerrarAlClickFuera)
    return () => document.removeEventListener('mousedown', cerrarAlClickFuera)
  }, [])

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
      if (active) setIglesias(data || [])
    }
    cargarIglesias()
    return () => {
      active = false
    }
  }, [esSuperAdmin, iglesiaIdUsuario])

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
          supabase
            .from('miembros')
            .select('id, iglesia_id, clase_id, activo, fecha_ingreso, created_at')
        ),
        aplicarIglesia(
          supabase.from('ministerios').select('id, iglesia_id, activo, created_at')
        ),
        aplicarIglesia(
          supabase
            .from('ministerio_miembros')
            .select('id, iglesia_id, ministerio_id, miembro_id, created_at')
        ),
        aplicarIglesia(
          supabase.from('clases').select('id, iglesia_id, activo, created_at')
        ),
        filtroId
          ? supabase
              .from('fuente_luz_cursos')
              .select('id, iglesia_id, created_at')
              .or(`iglesia_id.eq.${filtroId},iglesia_id.is.null`)
          : supabase.from('fuente_luz_cursos').select('id, iglesia_id, created_at'),
        aplicarIglesia(
          supabase
            .from('fuente_luz_inscripciones')
            .select('id, iglesia_id, curso_id, miembro_id, fecha_inicio, created_at')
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

  const iglesiaSeleccionadaObj = useMemo(
    () => iglesias.find((ig) => ig.id === iglesiaFiltro) || null,
    [iglesias, iglesiaFiltro]
  )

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

    // Asistencia del mes en curso hasta el día de hoy
    const hoy = new Date()
    const mesActual = hoy.getMonth()
    const anioHoy = hoy.getFullYear()
    const diaHoy = hoy.getDate()

    const cultosMesActual = cultos.filter((c) => {
      if (!c.fecha) return false
      const d = new Date(`${c.fecha}T00:00:00`)
      return (
        d.getFullYear() === anioHoy &&
        d.getMonth() === mesActual &&
        d.getDate() <= diaHoy
      )
    })

    const asistenciaMesActual = cultosMesActual.reduce(
      (acc, f) => acc + totalFila(f),
      0
    )
    const hombresMesActual = cultosMesActual.reduce(
      (acc, f) => acc + (Number(f.varones) || 0),
      0
    )
    const mujeresMesActual = cultosMesActual.reduce(
      (acc, f) => acc + (Number(f.mujeres) || 0),
      0
    )
    const ninosMesActual = cultosMesActual.reduce(
      (acc, f) => acc + (Number(f.ninos) || 0),
      0
    )
    const promedioMesActual =
      cultosMesActual.length > 0
        ? (asistenciaMesActual / cultosMesActual.length).toFixed(1)
        : '0.0'

    const cultosAnio = cultos.filter((c) => {
      const y = anioDeFecha(c.fecha)
      return y === anioNum && pasaPeriodo(c.fecha)
    })

    const cultosComp = cultos.filter((c) => {
      const y = anioDeFecha(c.fecha)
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

    // Acumulado mensual (línea comparativa)
    const serieAnio = Array(12).fill(0)
    const serieComp = Array(12).fill(0)

    cultos.forEach((f) => {
      const y = anioDeFecha(f.fecha)
      if (!y || !pasaPeriodo(f.fecha)) return
      const m = new Date(`${f.fecha}T00:00:00`).getMonth()
      if (y === anioNum) serieAnio[m] += totalFila(f)
      if (y === compNum) serieComp[m] += totalFila(f)
    })

    const acumAnio = serieAnio.reduce((acc, val, i) => {
      const prev = i > 0 ? acc[i - 1] : 0
      acc.push(prev + val)
      return acc
    }, [])

    const acumComp = serieComp.reduce((acc, val, i) => {
      const prev = i > 0 ? acc[i - 1] : 0
      acc.push(prev + val)
      return acc
    }, [])

    const maxAcum = Math.max(1, ...acumAnio, ...acumComp)

    // Filtro por año para tarjetas superiores y 3 tarjetas inferiores
    const hastaAnio = (valorFecha) => {
      const y = anioDeFecha(valorFecha)
      if (!y) return true
      return y <= anioNum
    }

    const miembrosActivosAnio = miembros.filter(
      (m) => m.activo !== false && hastaAnio(m.fecha_ingreso || m.created_at)
    ).length

    const ministeriosAnio = ministerios.filter((m) => hastaAnio(m.created_at))
    const idsMinisteriosAnio = new Set(ministeriosAnio.map((m) => m.id))
    const servidoresAnio = servidores.filter(
      (s) =>
        (!s.ministerio_id || idsMinisteriosAnio.has(s.ministerio_id)) &&
        hastaAnio(s.created_at)
    )
    const servidoresUnicos = new Set(servidoresAnio.map((s) => s.miembro_id)).size

    const clasesAnio = clases.filter((c) => hastaAnio(c.created_at))
    const miembrosEnClasesAnio = miembros.filter(
      (m) => Boolean(m.clase_id) && hastaAnio(m.fecha_ingreso || m.created_at)
    ).length

    const cursosFLAnio = cursosFL.filter((c) => hastaAnio(c.created_at))
    const inscripcionesFLAnio = inscripcionesFL.filter((i) =>
      hastaAnio(i.fecha_inicio || i.created_at)
    )
    const alumnosUnicos = new Set(inscripcionesFLAnio.map((i) => i.miembro_id)).size

    return {
      anioNum,
      compNum,
      nombreMesActual: MESES[mesActual],
      anioHoy,
      diaHoy,
      asistenciaMesActual,
      registrosMesActual: cultosMesActual.length,
      promedioMesActual,
      hombresMesActual,
      mujeresMesActual,
      ninosMesActual,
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
      miembrosActivosAnio,
      servidoresUnicos,
      totalMinisterios: ministeriosAnio.length,
      totalClases: clasesAnio.length,
      miembrosEnClases: miembrosEnClasesAnio,
      totalCursosFL: cursosFLAnio.length,
      alumnosUnicos,
      acumAnio,
      acumComp,
      maxAcum,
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

  const construirPathLineal = (valores, maxVal, width = 900, height = 220) => {
    const padX = 36
    const padTop = 16
    const padBottom = 26
    const usableW = width - padX * 2
    const usableH = height - padTop - padBottom

    return valores.map((v, i) => {
      const x = padX + (i / 11) * usableW
      const y = padTop + usableH - (v / maxVal) * usableH
      return { x, y, v }
    })
  }

  const puntosAnio = construirPathLineal(metricas.acumAnio, metricas.maxAcum)
  const puntosComp = construirPathLineal(metricas.acumComp, metricas.maxAcum)
  const toPointsStr = (pts) => pts.map((p) => `${p.x},${p.y}`).join(' ')

  const exportarExcel = () => {
    const filas = [
      ['Métrica', 'Valor'],
      [
        `Asistencia ${metricas.nombreMesActual} ${metricas.anioHoy} (al día ${metricas.diaHoy})`,
        metricas.asistenciaMesActual,
      ],
      ['Promedio mensual por registro', Number(metricas.promedioMesActual)],
      ['Varones (mes actual)', metricas.hombresMesActual],
      ['Mujeres (mes actual)', metricas.mujeresMesActual],
      ['Niños (mes actual)', metricas.ninosMesActual],
      [`Acumulado Anual (${metricas.anioNum})`, metricas.asistenciaAnio],
      ['Promedio anual por registro', Number(metricas.promedio)],
      ['Varones (anual)', metricas.hombres],
      ['Mujeres (anual)', metricas.mujeres],
      ['Niños (anual)', metricas.ninos],
      [`Comparativa (${metricas.compNum})`, metricas.asistenciaComp],
      [`Miembros Activos (${metricas.anioNum})`, metricas.miembrosActivosAnio],
      [`Alcance (${metricas.anioNum})`, metricas.alcance],
      [`Total Ministerios (${metricas.anioNum})`, metricas.totalMinisterios],
      [`Total Servidores (${metricas.anioNum})`, metricas.servidoresUnicos],
      [`Total Clases (${metricas.anioNum})`, metricas.totalClases],
      [`Total Miembros en Clases (${metricas.anioNum})`, metricas.miembrosEnClases],
      [`Total Cursos Fuente de Luz (${metricas.anioNum})`, metricas.totalCursosFL],
      [`Total Alumnos Fuente de Luz (${metricas.anioNum})`, metricas.alumnosUnicos],
    ]

    const escaparXml = (valor) =>
      String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')

    const filasXml = filas
      .map(
        (fila) =>
          `<Row>${fila
            .map((celda) => {
              const esNumero = typeof celda === 'number' && !Number.isNaN(celda)
              const tipo = esNumero ? 'Number' : 'String'
              return `<Cell><Data ss:Type="${tipo}">${escaparXml(celda)}</Data></Cell>`
            })
            .join('')}</Row>`
      )
      .join('')

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Dashboard">
    <Table>${filasXml}</Table>
  </Worksheet>
</Workbook>`

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dashboard_appavance_${metricas.anioNum}.xls`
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
            <div ref={comboboxIglesiaRef} className="relative w-64">
              <div className="flex items-center bg-white border border-slate-300 rounded-lg focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500 overflow-hidden">
                <input
                  type="text"
                  value={
                    dropdownIglesiaAbierto
                      ? busquedaIglesia
                      : iglesiaSeleccionadaObj?.nombre || busquedaIglesia
                  }
                  placeholder="Todas las iglesias (buscar...)"
                  onFocus={() => {
                    setBusquedaIglesia('')
                    setDropdownIglesiaAbierto(true)
                  }}
                  onChange={(e) => {
                    setBusquedaIglesia(e.target.value)
                    setDropdownIglesiaAbierto(true)
                  }}
                  className="w-full px-3 py-1.5 text-sm text-slate-800 bg-transparent focus:outline-none"
                />

                {iglesiaFiltro && (
                  <button
                    type="button"
                    title="Limpiar selección"
                    onClick={() => {
                      setIglesiaFiltro('')
                      setBusquedaIglesia('')
                      setDropdownIglesiaAbierto(false)
                    }}
                    className="px-2 text-xs text-slate-400 hover:text-slate-700"
                  >
                    ✕
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Abrir lista de iglesias"
                  onClick={() => setDropdownIglesiaAbierto((prev) => !prev)}
                  className="px-2.5 py-1.5 text-slate-500 hover:bg-slate-50 border-l border-slate-200 text-xs"
                >
                  ▾
                </button>
              </div>

              {dropdownIglesiaAbierto && (
                <div className="absolute left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIglesiaFiltro('')
                      setBusquedaIglesia('')
                      setDropdownIglesiaAbierto(false)
                    }}
                    className={`w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 ${
                      iglesiaFiltro === ''
                        ? 'bg-indigo-50 font-semibold text-indigo-700'
                        : 'text-slate-700'
                    }`}
                  >
                    Todas las iglesias
                  </button>

                  {iglesiasFiltradas.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-slate-400">
                      Sin coincidencias
                    </div>
                  ) : (
                    iglesiasFiltradas.map((ig) => (
                      <button
                        key={ig.id}
                        type="button"
                        onClick={() => {
                          setIglesiaFiltro(ig.id)
                          setBusquedaIglesia(ig.nombre)
                          setDropdownIglesiaAbierto(false)
                        }}
                        className={`w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 ${
                          iglesiaFiltro === ig.id
                            ? 'bg-indigo-50 font-semibold text-indigo-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {ig.nombre}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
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
            onClick={exportarExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
          >
            <Download size={15} /> Excel
          </button>
        </div>
      </div>

      {/* 4 Tarjetas KPI superiores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>
              ASISTENCIA ({metricas.nombreMesActual} al {metricas.diaHoy})
            </span>
            <Calendar size={16} className="text-indigo-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.asistenciaMesActual}
          </div>
          <div className="mt-2 text-xs font-medium text-indigo-600">
            Promedio: {metricas.promedioMesActual} por registro (
            {metricas.registrosMesActual})
          </div>
          <div className="mt-1 text-xs text-slate-500">
            H: {metricas.hombresMesActual} · M: {metricas.mujeresMesActual} · Niños:{' '}
            {metricas.ninosMesActual}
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
          <div className="mt-2 text-xs font-medium text-indigo-600">
            Promedio: {metricas.promedio} por registro ({metricas.registrosCount})
          </div>
          <div className="mt-1 text-xs text-slate-500">
            H: {metricas.hombres} · M: {metricas.mujeres} · Niños: {metricas.ninos}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {metricas.compNum}: {metricas.asistenciaComp}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>MIEMBROS ACTIVOS ({metricas.anioNum})</span>
            <Users size={16} className="text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.miembrosActivosAnio}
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

      {/* Gráfica LINEAL comparativa original */}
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

        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 900 220" className="w-full h-56">
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 16 + (1 - ratio) * 178
              const label = Math.round(metricas.maxAcum * ratio)
              return (
                <g key={ratio}>
                  <line
                    x1="36"
                    y1={y}
                    x2="864"
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                  <text x="4" y={y + 4} fontSize="10" fill="#64748b">
                    {label}
                  </text>
                </g>
              )
            })}

            <polyline
              fill="none"
              stroke="#0ea5e9"
              strokeWidth="2.5"
              strokeDasharray="5 4"
              points={toPointsStr(puntosComp)}
            />
            <polyline
              fill="none"
              stroke="#4f46e5"
              strokeWidth="2.5"
              points={toPointsStr(puntosAnio)}
            />

            {puntosComp.map((p, idx) => (
              <circle key={`c-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#0ea5e9">
                <title>{`${MESES[idx]} ${metricas.compNum}: ${p.v}`}</title>
              </circle>
            ))}

            {puntosAnio.map((p, idx) => (
              <circle key={`a-${idx}`} cx={p.x} cy={p.y} r="4" fill="#4f46e5">
                <title>{`${MESES[idx]} ${metricas.anioNum}: ${p.v}`}</title>
              </circle>
            ))}

            {MESES.map((mes, idx) => {
              const x = 36 + (idx / 11) * (900 - 72)
              return (
                <text
                  key={mes}
                  x={x}
                  y="214"
                  textAnchor="middle"
                  fontSize="11"
                  fill="#64748b"
                >
                  {mes}
                </text>
              )
            })}
          </svg>
        </div>
      </div>

      {/* 3 Tarjetas inferiores: SOLO TOTALES (filtrados por iglesia y año) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {puedeVerModulo('ministerios') && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
                <HandHeart size={16} />
                <span>Ministerios ({metricas.anioNum})</span>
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
                <span>Clases ({metricas.anioNum})</span>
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
                <span>Cursos (Fuente de Luz) ({metricas.anioNum})</span>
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