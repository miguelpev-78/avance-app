import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabaseClient'
import {
  Users,
  BookOpen,
  HandHeart,
  CalendarCheck,
  Sparkles,
  Download,
  Filter,
  Search,
  X,
} from 'lucide-react'

const COLORES_SERIE = {
  primario: '#4F46E5',
  comparativa: '#0EA5E9',
  acentoLuz: '#D97706',
  exito: '#059669',
  info: '#0284C7',
}

const MESES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

function GraficaComparativaLineas({
  anioPrincipal,
  anioComparar,
  seriePrincipal,
  serieComparar,
}) {
  const ancho = 720
  const alto = 240
  const padLeft = 48
  const padRight = 20
  const padTop = 20
  const padBottom = 34

  const maxValor = Math.max(1, ...seriePrincipal, ...serieComparar)
  const utilW = ancho - padLeft - padRight
  const utilH = alto - padTop - padBottom

  const construirPuntos = (serie) =>
    serie.map((val, idx) => {
      const x = padLeft + (idx / 11) * utilW
      const y = padTop + utilH - (val / maxValor) * utilH
      return { x, y, val }
    })

  const puntosA = construirPuntos(seriePrincipal)
  const puntosB = construirPuntos(serieComparar)

  const toPath = (pts) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ')

  const lineasGuia = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${ancho} ${alto}`}
        className="w-full min-w-[540px] h-60 select-none"
        role="img"
        aria-label="Comparativa mensual de asistencia entre dos años"
      >
        {lineasGuia.map((frac) => {
          const y = padTop + utilH - frac * utilH
          const etiqueta = Math.round(maxValor * frac)
          return (
            <g key={frac}>
              <line
                x1={padLeft}
                y1={y}
                x2={ancho - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={frac === 0 ? undefined : '4 4'}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#64748B"
              >
                {etiqueta.toLocaleString()}
              </text>
            </g>
          )
        })}

        {puntosA.map((p, i) => (
          <text
            key={MESES[i]}
            x={p.x}
            y={alto - 10}
            textAnchor="middle"
            fontSize="11"
            fill="#64748B"
          >
            {MESES[i]}
          </text>
        ))}

        {/* Año de comparación */}
        <path
          d={toPath(puntosB)}
          fill="none"
          stroke={COLORES_SERIE.comparativa}
          strokeWidth="2.5"
          strokeDasharray="5 4"
        />
        {puntosB.map((p, i) => (
          <circle key={`b-${i}`} cx={p.x} cy={p.y} r="3.5" fill={COLORES_SERIE.comparativa}>
            <title>{`${MESES[i]} ${anioComparar}: ${p.val.toLocaleString()}`}</title>
          </circle>
        ))}

        {/* Año principal */}
        <path
          d={toPath(puntosA)}
          fill="none"
          stroke={COLORES_SERIE.primario}
          strokeWidth="3"
        />
        {puntosA.map((p, i) => (
          <circle key={`a-${i}`} cx={p.x} cy={p.y} r="4" fill={COLORES_SERIE.primario}>
            <title>{`${MESES[i]} ${anioPrincipal}: ${p.val.toLocaleString()}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  )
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
  const anioActual = new Date().getFullYear()

  const [iglesias, setIglesias] = useState([])
  const [iglesiaSeleccionada, setIglesiaSeleccionada] = useState(
    esSuperAdmin ? 'todas' : iglesiaId || ''
  )
  const [busquedaIglesia, setBusquedaIglesia] = useState('')
  const [dropdownIglesiaAbierto, setDropdownIglesiaAbierto] = useState(false)
  const inputIglesiaRef = useRef(null)
  const dropdownIglesiaRef = useRef(null)
  const [posDropdown, setPosDropdown] = useState({ top: 0, left: 0, width: 0 })

  const [anio, setAnio] = useState(anioActual)
  const [anioComparar, setAnioComparar] = useState(anioActual - 1)
  const [mes, setMes] = useState('todos')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const [datos, setDatos] = useState({
    miembrosActivos: 0,
    miembrosSirviendo: 0,
    cultosAnioA: [],
    cultosAnioB: [],
    sesionesClase: [],
    ministeriosTabla: [],
    clasesTabla: [],
    cursosTabla: [],
  })

  // Solo super_admin ve el catálogo completo de iglesias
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

  // Posicionar portal del buscador de iglesias
  useEffect(() => {
    if (!dropdownIglesiaAbierto || !inputIglesiaRef.current) return
    const rect = inputIglesiaRef.current.getBoundingClientRect()
    setPosDropdown({
      top: rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 260),
    })

    const onClickOutside = (e) => {
      if (
        inputIglesiaRef.current &&
        !inputIglesiaRef.current.contains(e.target) &&
        dropdownIglesiaRef.current &&
        !dropdownIglesiaRef.current.contains(e.target)
      ) {
        setDropdownIglesiaAbierto(false)
      }
    }
    const onScroll = () => setDropdownIglesiaAbierto(false)

    document.addEventListener('mousedown', onClickOutside)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [dropdownIglesiaAbierto, busquedaIglesia])

  const iglesiasFiltradas = useMemo(() => {
    const q = busquedaIglesia.trim().toLowerCase()
    if (!q) return iglesias
    return iglesias.filter((ig) => ig.nombre.toLowerCase().includes(q))
  }, [iglesias, busquedaIglesia])

  useEffect(() => {
    const cargarDashboard = async () => {
      setLoading(true)
      setErrorMsg('')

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

      const inicioA = `${anio}-01-01`
      const finA = `${anio}-12-31`
      const inicioB = `${anioComparar}-01-01`
      const finB = `${anioComparar}-12-31`

      const consultaCursos = filtrarIglesia
        ? supabase
            .from('fuente_luz_cursos')
            .select('id, nombre, iglesia_id')
            .or(`iglesia_id.eq.${filtrarIglesia},iglesia_id.is.null`)
        : supabase.from('fuente_luz_cursos').select('id, nombre, iglesia_id')

      const [
        resMiembros,
        resMinMiembros,
        resMinisterios,
        resClases,
        resCursos,
        resInscripciones,
        resCultosA,
        resCultosB,
        resSesiones,
      ] = await Promise.all([
        aplicarFiltroIglesia(supabase.from('miembros').select('id, activo, clase_id')),
        aplicarFiltroIglesia(
          supabase.from('ministerio_miembros').select('ministerio_id, miembro_id')
        ),
        aplicarFiltroIglesia(supabase.from('ministerios').select('id, nombre')),
        aplicarFiltroIglesia(supabase.from('clases').select('id, nombre')),
        consultaCursos,
        aplicarFiltroIglesia(
          supabase
            .from('fuente_luz_inscripciones')
            .select('curso_id, miembro_id, estado, iglesia_id')
        ),
        aplicarFiltroIglesia(
          supabase
            .from('cultos_asistencia')
            .select(
              'fecha, servicio, servicio_otro, varones, mujeres, ninos, invitados_varones, invitados_mujeres, salvos, bautismos'
            )
            .gte('fecha', inicioA)
            .lte('fecha', finA)
        ),
        aplicarFiltroIglesia(
          supabase
            .from('cultos_asistencia')
            .select('fecha, varones, mujeres, ninos, invitados_varones, invitados_mujeres')
            .gte('fecha', inicioB)
            .lte('fecha', finB)
        ),
        aplicarFiltroIglesia(
          supabase
            .from('sesiones_lista')
            .select(
              'id, fecha, tipo, clase_id, titulo, invitados_varones, invitados_mujeres'
            )
            .gte('fecha', inicioA)
            .lte('fecha', finA)
        ),
      ])

      if (resCursos.error) {
        console.error('Dashboard fuente_luz_cursos error:', resCursos.error)
      }
      if (resInscripciones.error) {
        console.error('Dashboard fuente_luz_inscripciones error:', resInscripciones.error)
      }

      const primerError = [
        resMiembros.error,
        resMinMiembros.error,
        resMinisterios.error,
        resClases.error,
        resCursos.error,
        resInscripciones.error,
        resCultosA.error,
        resCultosB.error,
        resSesiones.error,
      ].find(Boolean)

      if (primerError) {
        setErrorMsg('Error al cargar métricas: ' + primerError.message)
      }

      const miembrosArr = resMiembros.data || []
      const miembrosActivosArr = miembrosArr.filter((m) => m.activo !== false)

      // Conteos por Ministerio
      const conteoMin = new Map()
      const sirviendoSet = new Set()
      for (const row of resMinMiembros.data || []) {
        sirviendoSet.add(row.miembro_id)
        conteoMin.set(row.ministerio_id, (conteoMin.get(row.ministerio_id) || 0) + 1)
      }
      const ministeriosTabla = (resMinisterios.data || [])
        .map((m) => ({
          id: m.id,
          nombre: m.nombre,
          miembros: conteoMin.get(m.id) || 0,
        }))
        .sort((a, b) => b.miembros - a.miembros)

      // Conteos por Clase
      const conteoClase = new Map()
      for (const m of miembrosActivosArr) {
        if (m.clase_id) {
          conteoClase.set(m.clase_id, (conteoClase.get(m.clase_id) || 0) + 1)
        }
      }
      const clasesTabla = (resClases.data || [])
        .map((c) => ({
          id: c.id,
          nombre: c.nombre,
          miembros: conteoClase.get(c.id) || 0,
        }))
        .sort((a, b) => b.miembros - a.miembros)

      // Conteos por Curso (Fuente de Luz) con respaldo si hay inscripciones huérfanas
      const mapaCursos = new Map(
        (resCursos.data || []).map((c) => [c.id, { id: c.id, nombre: c.nombre }])
      )
      const conteoCurso = new Map()
      for (const ins of resInscripciones.data || []) {
        const prev = conteoCurso.get(ins.curso_id) || { total: 0, concluidos: 0 }
        prev.total += 1
        const estado = String(ins.estado || '').trim().toLowerCase()
        if (
          estado === 'concluido' ||
          estado === 'graduado' ||
          estado === 'completado'
        ) {
          prev.concluidos += 1
        }
        conteoCurso.set(ins.curso_id, prev)

        if (!mapaCursos.has(ins.curso_id)) {
          mapaCursos.set(ins.curso_id, {
            id: ins.curso_id,
            nombre: 'Curso (verificar catálogo)',
          })
        }
      }
      const cursosTabla = Array.from(mapaCursos.values())
        .map((c) => ({
          id: c.id,
          nombre: c.nombre,
          miembros: conteoCurso.get(c.id)?.total || 0,
          concluidos: conteoCurso.get(c.id)?.concluidos || 0,
        }))
        .sort((a, b) => b.miembros - a.miembros)

      setDatos({
        miembrosActivos: miembrosActivosArr.length,
        miembrosSirviendo: sirviendoSet.size,
        cultosAnioA: resCultosA.data || [],
        cultosAnioB: resCultosB.data || [],
        sesionesClase: resSesiones.data || [],
        ministeriosTabla,
        clasesTabla,
        cursosTabla,
      })
      setLoading(false)
    }

    cargarDashboard()
  }, [anio, anioComparar, iglesiaSeleccionada, iglesiaId, esSuperAdmin])

  const calcularTotalFila = (r) =>
    Number(r.varones || 0) +
    Number(r.mujeres || 0) +
    Number(r.ninos || 0) +
    Number(r.invitados_varones || 0) +
    Number(r.invitados_mujeres || 0)

  const metricas = useMemo(() => {
    const serieA = Array(12).fill(0)
    const serieB = Array(12).fill(0)

    for (const r of datos.cultosAnioA) {
      const idx = Number(String(r.fecha || '').slice(5, 7)) - 1
      if (idx >= 0 && idx < 12) serieA[idx] += calcularTotalFila(r)
    }

    for (const r of datos.cultosAnioB) {
      const idx = Number(String(r.fecha || '').slice(5, 7)) - 1
      if (idx >= 0 && idx < 12) serieB[idx] += calcularTotalFila(r)
    }

    const registrosFiltrados =
      mes === 'todos'
        ? datos.cultosAnioA
        : datos.cultosAnioA.filter(
            (r) => Number(String(r.fecha || '').slice(5, 7)) - 1 === Number(mes)
          )

    let totalVarones = 0
    let totalMujeres = 0
    let totalNinos = 0
    let totalSalvos = 0
    let totalBautismos = 0
    let totalAsistencia = 0

    for (const r of registrosFiltrados) {
      const varones = Number(r.varones || 0)
      const mujeres = Number(r.mujeres || 0)
      const ninos = Number(r.ninos || 0)
      const invV = Number(r.invitados_varones || 0)
      const invM = Number(r.invitados_mujeres || 0)
      const totalFila = varones + mujeres + ninos + invV + invM

      totalVarones += varones + invV
      totalMujeres += mujeres + invM
      totalNinos += ninos
      totalSalvos += Number(r.salvos || 0)
      totalBautismos += Number(r.bautismos || 0)
      totalAsistencia += totalFila
    }

    const promedioAsistencia = registrosFiltrados.length
      ? (totalAsistencia / registrosFiltrados.length).toFixed(1)
      : '0.0'

    const acumuladoAnualA = serieA.reduce((a, b) => a + b, 0)
    const acumuladoAnualB = serieB.reduce((a, b) => a + b, 0)

    return {
      serieA,
      serieB,
      acumuladoAnualA,
      acumuladoAnualB,
      totalAsistencia,
      promedioAsistencia,
      registrosCount: registrosFiltrados.length,
      totalVarones,
      totalMujeres,
      totalNinos,
      totalSalvos,
      totalBautismos,
    }
  }, [datos, mes])

  const exportarCSV = () => {
    const etiquetaMes = mes === 'todos' ? 'Anual' : MESES[Number(mes)]
    const filas = [
      ['Mes', `Asistencia ${anio}`, `Asistencia ${anioComparar}`],
      ...MESES.map((m, i) => [m, metricas.serieA[i], metricas.serieB[i]]),
      [],
      ['Categoría', 'Nombre', 'Miembros'],
      ...datos.ministeriosTabla.map((m) => ['Ministerio', m.nombre, m.miembros]),
      ...datos.clasesTabla.map((c) => ['Clase', c.nombre, c.miembros]),
      ...datos.cursosTabla.map((cu) => ['Curso Fuente de Luz', cu.nombre, cu.miembros]),
    ]
    const csv = filas
      .map((row) => row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `dashboard-${anio}-vs-${anioComparar}-${etiquetaMes}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {/* Encabezado y filtros */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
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
            <div ref={inputIglesiaRef} className="relative">
              <Search
                size={15}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={
                  dropdownIglesiaAbierto
                    ? busquedaIglesia
                    : iglesiaSeleccionada === 'todas'
                    ? ''
                    : iglesias.find((i) => i.id === iglesiaSeleccionada)?.nombre || ''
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
                className="bg-white border border-slate-300 rounded-lg pl-8 pr-7 py-2 text-sm text-slate-700 w-60 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {iglesiaSeleccionada !== 'todas' && (
                <button
                  type="button"
                  title="Ver todas las iglesias"
                  onClick={() => {
                    setIglesiaSeleccionada('todas')
                    setBusquedaIglesia('')
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          <select
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700"
          >
            <option value="todos">Todo el año</option>
            {MESES.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value))}
            className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700"
          >
            {[anioActual - 3, anioActual - 2, anioActual - 1, anioActual, anioActual + 1].map(
              (y) => (
                <option key={y} value={y}>
                  Año {y}
                </option>
              )
            )}
          </select>

          <select
            value={anioComparar}
            onChange={(e) => setAnioComparar(Number(e.target.value))}
            className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700"
          >
            {[anioActual - 3, anioActual - 2, anioActual - 1, anioActual, anioActual + 1].map(
              (y) => (
                <option key={y} value={y}>
                  vs {y}
                </option>
              )
            )}
          </select>

          <button
            type="button"
            onClick={exportarCSV}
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
            <span>
              Asistencia ({mes === 'todos' ? anio : `${MESES[Number(mes)]} ${anio}`})
            </span>
            <CalendarCheck size={18} color={COLORES_SERIE.primario} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : metricas.totalAsistencia.toLocaleString()}
          </p>
          <p className="text-xs font-medium text-indigo-600 mt-1">
            Promedio: {metricas.promedioAsistencia} por registro ({metricas.registrosCount})
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            H: {metricas.totalVarones} · M: {metricas.totalMujeres} · Niños: {metricas.totalNinos}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Acumulado anual</span>
            <CalendarCheck size={18} color={COLORES_SERIE.comparativa} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : metricas.acumuladoAnualA.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {anioComparar}: {metricas.acumuladoAnualB.toLocaleString()}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Miembros activos</span>
            <Users size={18} color={COLORES_SERIE.exito} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading ? '—' : datos.miembrosActivos.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Sirviendo en ministerios: {datos.miembrosSirviendo}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Alcance ({anio})</span>
            <Sparkles size={18} color={COLORES_SERIE.acentoLuz} />
          </div>
          <p className="text-3xl font-bold text-slate-800 mt-2">
            {loading
              ? '—'
              : (metricas.totalSalvos + metricas.totalBautismos).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Salvos: {metricas.totalSalvos} · Bautismos: {metricas.totalBautismos}
          </p>
        </div>
      </div>

      {/* Gráfica de líneas comparativa 2 años */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="font-semibold text-slate-800">
              Asistencia acumulada por mes (comparativa de 2 años)
            </h2>
            <p className="text-xs text-slate-500">
              Total anual {anio}: {metricas.acumuladoAnualA.toLocaleString()} vs {anioComparar}:{' '}
              {metricas.acumuladoAnualB.toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span
                className="w-3 h-1 rounded-full inline-block"
                style={{ backgroundColor: COLORES_SERIE.primario }}
              />
              {anio}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span
                className="w-3 h-1 rounded-full inline-block"
                style={{ backgroundColor: COLORES_SERIE.comparativa }}
              />
              {anioComparar}
            </span>
          </div>
        </div>

        <GraficaComparativaLineas
          anioPrincipal={anio}
          anioComparar={anioComparar}
          seriePrincipal={metricas.serieA}
          serieComparar={metricas.serieB}
        />
      </div>

      {/* Tablas con conteo de miembros: Ministerios, Clases y Cursos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 flex items-center gap-2 text-sm">
              <HandHeart size={16} className="text-indigo-600" />
              Ministerios
            </h2>
            <button
              type="button"
              onClick={() => onIrA('ministerios')}
              className="text-xs text-indigo-600 hover:underline"
            >
              Ver módulo
            </button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <th className="text-left py-2.5 px-4 font-medium">Ministerio</th>
                <th className="text-right py-2.5 px-4 font-medium">Miembros</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datos.ministeriosTabla.length === 0 ? (
                <tr>
                  <td colSpan="2" className="py-5 text-center text-slate-400">
                    Sin ministerios
                  </td>
                </tr>
              ) : (
                datos.ministeriosTabla.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 text-slate-700">{m.nombre}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-800">
                      {m.miembros}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 flex items-center gap-2 text-sm">
              <BookOpen size={16} className="text-sky-600" />
              Clases
            </h2>
            <button
              type="button"
              onClick={() => onIrA('clases')}
              className="text-xs text-indigo-600 hover:underline"
            >
              Ver módulo
            </button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <th className="text-left py-2.5 px-4 font-medium">Clase</th>
                <th className="text-right py-2.5 px-4 font-medium">Miembros</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datos.clasesTabla.length === 0 ? (
                <tr>
                  <td colSpan="2" className="py-5 text-center text-slate-400">
                    Sin clases
                  </td>
                </tr>
              ) : (
                datos.clasesTabla.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 text-slate-700">{c.nombre}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-800">
                      {c.miembros}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 flex items-center gap-2 text-sm">
              <Sparkles size={16} className="text-amber-600" />
              Cursos (Fuente de Luz)
            </h2>
            {puedeVer('fuente_de_luz') && (
              <button
                type="button"
                onClick={() => onIrA('fuente_de_luz')}
                className="text-xs text-indigo-600 hover:underline"
              >
                Ver módulo
              </button>
            )}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <th className="text-left py-2.5 px-4 font-medium">Curso</th>
                <th className="text-right py-2.5 px-4 font-medium">Miembros</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datos.cursosTabla.length === 0 ? (
                <tr>
                  <td colSpan="2" className="py-5 text-center text-slate-400">
                    Sin cursos
                  </td>
                </tr>
              ) : (
                datos.cursosTabla.map((cu) => (
                  <tr key={cu.id}>
                    <td className="py-2.5 px-4 text-slate-700">
                      {cu.nombre}
                      <span className="block text-[11px] text-slate-400">
                        Concluidos: {cu.concluidos}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-800">
                      {cu.miembros}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Portal del buscador de iglesias */}
      {esSuperAdmin &&
        dropdownIglesiaAbierto &&
        createPortal(
          <div
            ref={dropdownIglesiaRef}
            style={{
              position: 'fixed',
              top: `${posDropdown.top}px`,
              left: `${posDropdown.left}px`,
              width: `${posDropdown.width}px`,
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-lg shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setIglesiaSeleccionada('todas')
                setBusquedaIglesia('')
                setDropdownIglesiaAbierto(false)
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 font-medium text-indigo-700"
            >
              Todas las iglesias
            </button>
            {iglesiasFiltradas.length === 0 ? (
              <div className="px-3 py-2.5 text-sm text-slate-400">Sin coincidencias</div>
            ) : (
              iglesiasFiltradas.map((ig) => (
                <button
                  key={ig.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setIglesiaSeleccionada(ig.id)
                    setBusquedaIglesia(ig.nombre)
                    setDropdownIglesiaAbierto(false)
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 text-slate-700"
                >
                  {ig.nombre}
                </button>
              ))
            )}
          </div>,
          document.body
        )}
    </div>
  )
}