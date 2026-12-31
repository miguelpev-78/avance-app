import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  Flame,
  Plus,
  BookOpen,
  Users,
  CheckCircle2,
  Circle,
  Trash2,
  X,
  Search,
  Award,
  Save,
} from 'lucide-react'
import Paginacion from './Paginacion'

const POR_PAGINA = 10

const obtenerNombreMiembro = (m) => {
  if (!m) return 'Sin nombre'
  if (m.nombre_completo) return m.nombre_completo
  const nom = m.nombre || m.nombres || m.primer_nombre || ''
  const ape = m.apellido || m.apellidos || m.primer_apellido || ''
  return `${nom} ${ape}`.trim() || m.email || 'Miembro'
}

export default function FuenteDeLuz({ user, soloLectura = false }) {
  const iglesiaId = user?.app_metadata?.iglesia_id || null
  const esSuperAdmin = user?.app_metadata?.rol === 'super_admin'

  const [tab, setTab] = useState('inscripciones') // 'inscripciones' | 'cursos'
  const [iglesiaActivaId, setIglesiaActivaId] = useState(iglesiaId || '')
  const [iglesias, setIglesias] = useState([])

  const [cursos, setCursos] = useState([])
  const [capitulos, setCapitulos] = useState([])
  const [miembros, setMiembros] = useState([])
  const [inscripciones, setInscripciones] = useState([])
  const [progreso, setProgreso] = useState([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [okMsg, setOkMsg] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)

  // Modal: Nuevo Curso
  const [modalCurso, setModalCurso] = useState(false)
  const [cursoForm, setCursoForm] = useState({ nombre: '', descripcion: '' })

  // Modal: Capítulos de un curso
  const [cursoSeleccionado, setCursoSeleccionado] = useState(null)
  const [capForm, setCapForm] = useState({ numero: 1, titulo: '', total_versiculos: 1 })

  // Modal: Inscribir miembros (buscador + selección múltiple)
  const [modalInscribir, setModalInscribir] = useState(false)
  const [busquedaMiembroModal, setBusquedaMiembroModal] = useState('')
  const [miembrosSeleccionados, setMiembrosSeleccionados] = useState([])
  const [inscripcionForm, setInscripcionForm] = useState({
    curso_id: '',
    fecha_inicio: new Date().toISOString().split('T')[0],
  })

  // Modal: Progreso de estudiante (versículos + exámenes)
  const [inscripcionActiva, setInscripcionActiva] = useState(null)
  const [progresoDraft, setProgresoDraft] = useState({})
  const [examenesDraft, setExamenesDraft] = useState({
    examen_1_aprobado: false,
    examen_1_nota: '',
    examen_2_aprobado: false,
    examen_2_nota: '',
  })

  const flash = (msg) => {
    setOkMsg(msg)
    setErrorMsg('')
    setTimeout(() => setOkMsg(''), 3500)
  }

  useEffect(() => {
    const init = async () => {
      if (iglesiaId) {
        setIglesiaActivaId(iglesiaId)
        return
      }
      if (esSuperAdmin) {
        const { data } = await supabase.from('iglesias').select('id, nombre').order('nombre')
        if (data && data.length > 0) {
          setIglesias(data)
          setIglesiaActivaId(data[0].id)
        }
      }
    }
    init()
  }, [iglesiaId, esSuperAdmin])

  const cargarTodo = async (idIglesia) => {
    if (!idIglesia) return
    setLoading(true)
    setErrorMsg('')
    try {
      const [resCursos, resMiembros, resIns] = await Promise.all([
        supabase
          .from('fuente_luz_cursos')
          .select('*')
          .eq('iglesia_id', idIglesia)
          .order('nombre'),
        supabase.from('miembros').select('*').eq('iglesia_id', idIglesia),
        supabase
          .from('fuente_luz_inscripciones')
          .select('*')
          .eq('iglesia_id', idIglesia)
          .order('created_at', { ascending: false }),
      ])

      const cursosData = resCursos.data || []
      const insData = resIns.data || []
      setCursos(cursosData)
      setMiembros(
        (resMiembros.data || []).sort((a, b) =>
          obtenerNombreMiembro(a).localeCompare(obtenerNombreMiembro(b), 'es')
        )
      )
      setInscripciones(insData)

      if (cursosData.length > 0) {
        const { data: caps } = await supabase
          .from('fuente_luz_capitulos')
          .select('*')
          .in('curso_id', cursosData.map((c) => c.id))
          .order('numero')
        setCapitulos(caps || [])
      } else {
        setCapitulos([])
      }

      if (insData.length > 0) {
        const { data: prog } = await supabase
          .from('fuente_luz_progreso_capitulos')
          .select('*')
          .in('inscripcion_id', insData.map((i) => i.id))
        setProgreso(prog || [])
      } else {
        setProgreso([])
      }
    } catch (e) {
      setErrorMsg('Error cargando Fuente de Luz: ' + e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (iglesiaActivaId) cargarTodo(iglesiaActivaId)
  }, [iglesiaActivaId])

  // Helpers de cálculo
  const getCapitulosCurso = (cursoId) =>
    capitulos.filter((c) => c.curso_id === cursoId).sort((a, b) => a.numero - b.numero)

  const getResumenInscripcion = (ins) => {
    const caps = getCapitulosCurso(ins.curso_id)
    const totalVersiculos = caps.reduce((acc, c) => acc + (Number(c.total_versiculos) || 0), 0)
    const progIns = progreso.filter((p) => p.inscripcion_id === ins.id)
    const dados = caps.reduce((acc, c) => {
      const p = progIns.find((x) => x.capitulo_id === c.id)
      const val = Math.min(Number(p?.versiculos_dados || 0), Number(c.total_versiculos || 0))
      return acc + val
    }, 0)

    const versiculosCompletos = totalVersiculos > 0 && dados >= totalVersiculos
    const cumpleTodo = Boolean(ins.examen_1_aprobado && ins.examen_2_aprobado && versiculosCompletos)

    return {
      totalCapitulos: caps.length,
      totalVersiculos,
      dados,
      versiculosCompletos,
      cumpleTodo,
    }
  }

  const inscripcionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return inscripciones
    return inscripciones.filter((ins) => {
      const m = miembros.find((x) => x.id === ins.miembro_id)
      const c = cursos.find((x) => x.id === ins.curso_id)
      return (
        obtenerNombreMiembro(m).toLowerCase().includes(q) ||
        (c?.nombre || '').toLowerCase().includes(q) ||
        (ins.estado || '').toLowerCase().includes(q)
      )
    })
  }, [inscripciones, miembros, cursos, busqueda])

  const totalPaginas = Math.ceil(inscripcionesFiltradas.length / POR_PAGINA)
  const paginadas = inscripcionesFiltradas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)

  // --- Helpers modal inscripción múltiple ---
  const idsYaInscritosEnCurso = useMemo(() => {
    if (!inscripcionForm.curso_id) return new Set()
    return new Set(
      inscripciones
        .filter((i) => i.curso_id === inscripcionForm.curso_id)
        .map((i) => i.miembro_id)
    )
  }, [inscripciones, inscripcionForm.curso_id])

  const miembrosDisponiblesModal = useMemo(() => {
    const q = busquedaMiembroModal.trim().toLowerCase()
    return miembros.filter((m) => {
      if (!q) return true
      return (
        obtenerNombreMiembro(m).toLowerCase().includes(q) ||
        String(m.email || m.correo || '').toLowerCase().includes(q)
      )
    })
  }, [miembros, busquedaMiembroModal])

  const toggleMiembroModal = (id) => {
    if (idsYaInscritosEnCurso.has(id)) return
    setMiembrosSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const abrirModalInscribir = () => {
    setBusquedaMiembroModal('')
    setMiembrosSeleccionados([])
    setInscripcionForm({
      curso_id: cursos[0]?.id || '',
      fecha_inicio: new Date().toISOString().split('T')[0],
    })
    setModalInscribir(true)
  }

  // --- Acciones Cursos ---
  const crearCurso = async (e) => {
    e.preventDefault()
    if (soloLectura || !cursoForm.nombre.trim()) return
    setSaving(true)
    const { error } = await supabase.from('fuente_luz_cursos').insert({
      iglesia_id: iglesiaActivaId,
      nombre: cursoForm.nombre.trim(),
      descripcion: cursoForm.descripcion.trim() || null,
    })
    setSaving(false)
    if (error) {
      setErrorMsg(error.message)
    } else {
      setCursoForm({ nombre: '', descripcion: '' })
      setModalCurso(false)
      await cargarTodo(iglesiaActivaId)
      flash('Curso creado correctamente.')
    }
  }

  const eliminarCurso = async (id) => {
    if (soloLectura || !window.confirm('¿Eliminar este curso y sus capítulos/inscripciones?')) return
    const { error } = await supabase.from('fuente_luz_cursos').delete().eq('id', id)
    if (error) setErrorMsg(error.message)
    else {
      await cargarTodo(iglesiaActivaId)
      flash('Curso eliminado.')
    }
  }

  const abrirCapitulos = (curso) => {
    const caps = getCapitulosCurso(curso.id)
    setCursoSeleccionado(curso)
    setCapForm({
      numero: caps.length + 1,
      titulo: '',
      total_versiculos: 1,
    })
  }

  const agregarCapitulo = async (e) => {
    e.preventDefault()
    if (soloLectura || !cursoSeleccionado) return
    setSaving(true)
    const { error } = await supabase.from('fuente_luz_capitulos').insert({
      curso_id: cursoSeleccionado.id,
      numero: Number(capForm.numero) || 1,
      titulo: capForm.titulo.trim() || `Capítulo ${capForm.numero}`,
      total_versiculos: Number(capForm.total_versiculos) || 0,
    })
    setSaving(false)
    if (error) {
      setErrorMsg(error.message)
    } else {
      await cargarTodo(iglesiaActivaId)
      setCapForm((prev) => ({
        numero: Number(prev.numero) + 1,
        titulo: '',
        total_versiculos: 1,
      }))
      flash('Capítulo agregado.')
    }
  }

  const eliminarCapitulo = async (capId) => {
    if (soloLectura || !window.confirm('¿Eliminar este capítulo?')) return
    const { error } = await supabase.from('fuente_luz_capitulos').delete().eq('id', capId)
    if (error) setErrorMsg(error.message)
    else await cargarTodo(iglesiaActivaId)
  }

  // --- Acciones Inscripciones ---
  const inscribirMiembros = async (e) => {
    e.preventDefault()
    if (soloLectura || !inscripcionForm.curso_id || miembrosSeleccionados.length === 0) return

    const idsValidos = miembrosSeleccionados.filter(
      (id) => !idsYaInscritosEnCurso.has(id)
    )
    if (idsValidos.length === 0) return

    setSaving(true)
    setErrorMsg('')
    const filas = idsValidos.map((miembro_id) => ({
      iglesia_id: iglesiaActivaId,
      miembro_id,
      curso_id: inscripcionForm.curso_id,
      fecha_inicio: inscripcionForm.fecha_inicio,
      estado: 'En curso',
    }))

    const { error } = await supabase.from('fuente_luz_inscripciones').insert(filas)
    setSaving(false)

    if (error) {
      setErrorMsg(error.message)
    } else {
      setModalInscribir(false)
      setMiembrosSeleccionados([])
      setBusquedaMiembroModal('')
      await cargarTodo(iglesiaActivaId)
      flash(
        idsValidos.length === 1
          ? 'Miembro inscrito en el curso.'
          : `${idsValidos.length} miembros inscritos en el curso.`
      )
    }
  }

  const eliminarInscripcion = async (id) => {
    if (soloLectura || !window.confirm('¿Eliminar esta inscripción?')) return
    const { error } = await supabase.from('fuente_luz_inscripciones').delete().eq('id', id)
    if (error) setErrorMsg(error.message)
    else {
      await cargarTodo(iglesiaActivaId)
      flash('Inscripción eliminada.')
    }
  }

  // --- Modal Progreso (versículos + exámenes) ---
  const abrirProgreso = (ins) => {
    const caps = getCapitulosCurso(ins.curso_id)
    const draft = {}
    caps.forEach((c) => {
      const p = progreso.find((x) => x.inscripcion_id === ins.id && x.capitulo_id === c.id)
      draft[c.id] = p ? p.versiculos_dados : 0
    })
    setProgresoDraft(draft)
    setExamenesDraft({
      examen_1_aprobado: Boolean(ins.examen_1_aprobado),
      examen_1_nota: ins.examen_1_nota ?? '',
      examen_2_aprobado: Boolean(ins.examen_2_aprobado),
      examen_2_nota: ins.examen_2_nota ?? '',
    })
    setInscripcionActiva(ins)
  }

  const guardarProgreso = async (e) => {
    e.preventDefault()
    if (soloLectura || !inscripcionActiva) return
    setSaving(true)
    setErrorMsg('')
    try {
      const caps = getCapitulosCurso(inscripcionActiva.curso_id)
      let totalReq = 0
      let totalDados = 0

      for (const c of caps) {
        const req = Number(c.total_versiculos) || 0
        const val = Math.max(0, Math.min(Number(progresoDraft[c.id]) || 0, req))
        totalReq += req
        totalDados += val

        const { error: errUp } = await supabase
          .from('fuente_luz_progreso_capitulos')
          .upsert(
            {
              inscripcion_id: inscripcionActiva.id,
              capitulo_id: c.id,
              versiculos_dados: val,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'inscripcion_id,capitulo_id' }
          )
        if (errUp) throw errUp
      }

      const versiculosCompletos = totalReq > 0 && totalDados >= totalReq
      const graduado =
        examenesDraft.examen_1_aprobado &&
        examenesDraft.examen_2_aprobado &&
        versiculosCompletos

      const { error: errIns } = await supabase
        .from('fuente_luz_inscripciones')
        .update({
          examen_1_aprobado: examenesDraft.examen_1_aprobado,
          examen_1_nota:
            examenesDraft.examen_1_nota === '' ? null : Number(examenesDraft.examen_1_nota),
          examen_2_aprobado: examenesDraft.examen_2_aprobado,
          examen_2_nota:
            examenesDraft.examen_2_nota === '' ? null : Number(examenesDraft.examen_2_nota),
          estado: graduado ? 'Graduado' : 'En curso',
        })
        .eq('id', inscripcionActiva.id)

      if (errIns) throw errIns

      setInscripcionActiva(null)
      await cargarTodo(iglesiaActivaId)
      flash(
        graduado
          ? '¡Progreso guardado! El estudiante completó el curso y pasó a Graduado.'
          : 'Progreso actualizado correctamente.'
      )
    } catch (err) {
      setErrorMsg('Error guardando progreso: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Flame className="text-amber-500" size={26} />
            Fuente de Luz
          </h1>
          <p className="text-sm text-slate-500">
            Control de cursos, capítulos, versículos memorizados y exámenes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!iglesiaId && iglesias.length > 1 && (
            <select
              value={iglesiaActivaId}
              onChange={(e) => setIglesiaActivaId(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {iglesias.map((ig) => (
                <option key={ig.id} value={ig.id}>
                  {ig.nombre}
                </option>
              ))}
            </select>
          )}

          {!soloLectura && tab === 'inscripciones' && (
            <button
              onClick={abrirModalInscribir}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-1.5"
            >
              <Plus size={16} />
              Inscribir Miembros
            </button>
          )}

          {!soloLectura && tab === 'cursos' && (
            <button
              onClick={() => setModalCurso(true)}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-1.5"
            >
              <Plus size={16} />
              Nuevo Curso
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {okMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {okMsg}
        </div>
      )}

      {/* Pestañas */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('inscripciones')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 flex items-center gap-2 transition ${
            tab === 'inscripciones'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Users size={16} />
          Estudiantes e Inscripciones
        </button>
        <button
          onClick={() => setTab('cursos')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 flex items-center gap-2 transition ${
            tab === 'cursos'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <BookOpen size={16} />
          Cursos y Capítulos
        </button>
      </div>

      {/* TAB 1: INSCRIPCIONES */}
      {tab === 'inscripciones' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value)
                setPagina(1)
              }}
              placeholder="Buscar por miembro, curso o estado..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-slate-500 text-sm">Cargando...</div>
            ) : inscripcionesFiltradas.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-sm">
                Aún no hay miembros inscritos en cursos de Fuente de Luz.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                        <th className="py-3 px-4">Miembro</th>
                        <th className="py-3 px-4">Curso</th>
                        <th className="py-3 px-4">Versículos</th>
                        <th className="py-3 px-4">Exámenes (1 / 2)</th>
                        <th className="py-3 px-4">Estado</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginadas.map((ins) => {
                        const m = miembros.find((x) => x.id === ins.miembro_id)
                        const c = cursos.find((x) => x.id === ins.curso_id)
                        const res = getResumenInscripcion(ins)
                        const pct =
                          res.totalVersiculos > 0
                            ? Math.round((res.dados / res.totalVersiculos) * 100)
                            : 0

                        return (
                          <tr key={ins.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-medium text-slate-800">
                              {obtenerNombreMiembro(m)}
                            </td>
                            <td className="py-3 px-4 text-slate-600">{c?.nombre || '-'}</td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-slate-700 w-16">
                                  {res.dados} / {res.totalVersiculos}
                                </span>
                                <div className="w-20 h-2 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${
                                      res.versiculosCompletos ? 'bg-emerald-500' : 'bg-indigo-500'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 text-xs">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                                    ins.examen_1_aprobado
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {ins.examen_1_aprobado ? (
                                    <CheckCircle2 size={12} />
                                  ) : (
                                    <Circle size={12} />
                                  )}
                                  Ex. 1
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                                    ins.examen_2_aprobado
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {ins.examen_2_aprobado ? (
                                    <CheckCircle2 size={12} />
                                  ) : (
                                    <Circle size={12} />
                                  )}
                                  Ex. 2
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  ins.estado === 'Graduado' || res.cumpleTodo
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {(ins.estado === 'Graduado' || res.cumpleTodo) && (
                                  <Award size={12} />
                                )}
                                {res.cumpleTodo ? 'Graduado' : ins.estado || 'En curso'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                              <button
                                onClick={() => abrirProgreso(ins)}
                                className="px-2.5 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                              >
                                {soloLectura ? 'Ver progreso' : 'Progreso'}
                              </button>
                              {!soloLectura && (
                                <button
                                  onClick={() => eliminarInscripcion(ins.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                                  title="Eliminar inscripción"
                                >
                                  <Trash2 size={16} className="inline" />
                                </button>
                              )}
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
                  totalItems={inscripcionesFiltradas.length}
                  porPagina={POR_PAGINA}
                  onChange={setPagina}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CURSOS Y CAPÍTULOS */}
      {tab === 'cursos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cursos.length === 0 ? (
            <div className="col-span-full bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
              Aún no hay cursos creados. Presiona <strong>Nuevo Curso</strong> para empezar.
            </div>
          ) : (
            cursos.map((curso) => {
              const caps = getCapitulosCurso(curso.id)
              const totalVers = caps.reduce((a, c) => a + (Number(c.total_versiculos) || 0), 0)
              return (
                <div
                  key={curso.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-slate-800">{curso.nombre}</h3>
                      {!soloLectura && (
                        <button
                          onClick={() => eliminarCurso(curso.id)}
                          className="text-slate-400 hover:text-red-500"
                          title="Eliminar curso"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                    {curso.descripcion && (
                      <p className="text-xs text-slate-500 mt-1">{curso.descripcion}</p>
                    )}
                    <div className="flex items-center gap-3 mt-3 text-xs text-slate-600">
                      <span className="px-2 py-0.5 bg-slate-100 rounded-full">
                        {caps.length} capítulos
                      </span>
                      <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full">
                        {totalVers} versículos
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => abrirCapitulos(curso)}
                    className="w-full py-2 text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
                  >
                    {soloLectura ? 'Ver capítulos' : 'Gestionar capítulos y versículos'}
                  </button>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* MODAL: NUEVO CURSO */}
      {modalCurso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">Nuevo Curso</h2>
              <button onClick={() => setModalCurso(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={crearCurso} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nombre del curso *</label>
                <input
                  type="text"
                  required
                  value={cursoForm.nombre}
                  onChange={(e) => setCursoForm({ ...cursoForm, nombre: e.target.value })}
                  placeholder="Ej. Vida Cristiana, El Camino a la Paz..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
                <textarea
                  rows="2"
                  value={cursoForm.descripcion}
                  onChange={(e) => setCursoForm({ ...cursoForm, descripcion: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalCurso(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Crear Curso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CAPÍTULOS DEL CURSO */}
      {cursoSeleccionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-800">{cursoSeleccionado.nombre}</h2>
                <p className="text-xs text-slate-500">Capítulos y versículos requeridos</p>
              </div>
              <button
                onClick={() => setCursoSeleccionado(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {!soloLectura && (
                <form
                  onSubmit={agregarCapitulo}
                  className="grid grid-cols-12 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
                >
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-500 mb-0.5">Cap. #</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={capForm.numero}
                      onChange={(e) => setCapForm({ ...capForm, numero: e.target.value })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div className="col-span-5">
                    <label className="block text-[11px] text-slate-500 mb-0.5">Título</label>
                    <input
                      type="text"
                      placeholder="Opcional"
                      value={capForm.titulo}
                      onChange={(e) => setCapForm({ ...capForm, titulo: e.target.value })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[11px] text-slate-500 mb-0.5">Versículos</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={capForm.total_versiculos}
                      onChange={(e) =>
                        setCapForm({ ...capForm, total_versiculos: e.target.value })
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div className="col-span-2 flex items-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full py-1.5 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
                    >
                      +
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {getCapitulosCurso(cursoSeleccionado.id).length === 0 ? (
                  <div className="p-4 text-center text-sm text-slate-400">
                    Este curso aún no tiene capítulos.
                  </div>
                ) : (
                  getCapitulosCurso(cursoSeleccionado.id).map((cap) => (
                    <div
                      key={cap.id}
                      className="flex items-center justify-between px-4 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-slate-700">Cap. {cap.numero}:</span>{' '}
                        <span className="text-slate-600">{cap.titulo}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                          {cap.total_versiculos} versículos
                        </span>
                        {!soloLectura && (
                          <button
                            onClick={() => eliminarCapitulo(cap.id)}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INSCRIBIR MIEMBROS (BUSCADOR + SELECCIÓN MÚLTIPLE) */}
      {modalInscribir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Inscribir Miembros</h2>
                <p className="text-xs text-slate-500">
                  {miembrosSeleccionados.length} seleccionado(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalInscribir(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={inscribirMiembros} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Curso *</label>
                  <select
                    required
                    value={inscripcionForm.curso_id}
                    onChange={(e) => {
                      setInscripcionForm({ ...inscripcionForm, curso_id: e.target.value })
                      setMiembrosSeleccionados([])
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">Selecciona un curso...</option>
                    {cursos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Fecha de inicio
                  </label>
                  <input
                    type="date"
                    value={inscripcionForm.fecha_inicio}
                    onChange={(e) =>
                      setInscripcionForm({ ...inscripcionForm, fecha_inicio: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={16}
                  />
                  <input
                    type="text"
                    value={busquedaMiembroModal}
                    onChange={(e) => setBusquedaMiembroModal(e.target.value)}
                    placeholder="Buscar miembro por nombre o correo..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{miembrosDisponiblesModal.length} resultado(s)</span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const elegibles = miembrosDisponiblesModal
                          .map((m) => m.id)
                          .filter((id) => !idsYaInscritosEnCurso.has(id))
                        setMiembrosSeleccionados((prev) =>
                          Array.from(new Set([...prev, ...elegibles]))
                        )
                      }}
                      className="text-indigo-600 hover:underline font-medium"
                    >
                      Seleccionar visibles
                    </button>
                    {miembrosSeleccionados.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMiembrosSeleccionados([])}
                        className="text-slate-500 hover:underline"
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {miembrosDisponiblesModal.length === 0 ? (
                    <div className="p-4 text-center text-sm text-slate-400">
                      No hay miembros que coincidan con la búsqueda.
                    </div>
                  ) : (
                    miembrosDisponiblesModal.map((m) => {
                      const yaInscrito = idsYaInscritosEnCurso.has(m.id)
                      const checked = miembrosSeleccionados.includes(m.id)
                      return (
                        <label
                          key={m.id}
                          className={`flex items-center justify-between px-3.5 py-2.5 text-sm ${
                            yaInscrito
                              ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                              : checked
                              ? 'bg-indigo-50/70 cursor-pointer'
                              : 'hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={yaInscrito}
                              checked={yaInscrito || checked}
                              onChange={() => toggleMiembroModal(m.id)}
                              className="w-4 h-4 text-indigo-600 rounded"
                            />
                            <span className="truncate font-medium">
                              {obtenerNombreMiembro(m)}
                            </span>
                          </div>
                          {yaInscrito && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 shrink-0">
                              Ya inscrito
                            </span>
                          )}
                        </label>
                      )
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalInscribir(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || miembrosSeleccionados.length === 0}
                  className="px-4 py-2 text-sm text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
                >
                  {saving
                    ? 'Guardando...'
                    : `Inscribir (${miembrosSeleccionados.length})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PROGRESO (EXÁMENES + VERSÍCULOS POR CAPÍTULO) */}
      {inscripcionActiva && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={guardarProgreso}
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  {obtenerNombreMiembro(
                    miembros.find((m) => m.id === inscripcionActiva.miembro_id)
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  {cursos.find((c) => c.id === inscripcionActiva.curso_id)?.nombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInscripcionActiva(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Exámenes */}
              <div>
                <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
                  Exámenes del curso (debe aprobar los 2)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 border border-slate-200 rounded-xl space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={soloLectura}
                        checked={examenesDraft.examen_1_aprobado}
                        onChange={(e) =>
                          setExamenesDraft({
                            ...examenesDraft,
                            examen_1_aprobado: e.target.checked,
                          })
                        }
                        className="w-4 h-4 text-emerald-600 rounded"
                      />
                      Examen 1 aprobado
                    </label>
                    <input
                      type="number"
                      placeholder="Nota (opcional)"
                      disabled={soloLectura}
                      value={examenesDraft.examen_1_nota}
                      onChange={(e) =>
                        setExamenesDraft({ ...examenesDraft, examen_1_nota: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>

                  <div className="p-3 border border-slate-200 rounded-xl space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={soloLectura}
                        checked={examenesDraft.examen_2_aprobado}
                        onChange={(e) =>
                          setExamenesDraft({
                            ...examenesDraft,
                            examen_2_aprobado: e.target.checked,
                          })
                        }
                        className="w-4 h-4 text-emerald-600 rounded"
                      />
                      Examen 2 aprobado
                    </label>
                    <input
                      type="number"
                      placeholder="Nota (opcional)"
                      disabled={soloLectura}
                      value={examenesDraft.examen_2_nota}
                      onChange={(e) =>
                        setExamenesDraft({ ...examenesDraft, examen_2_nota: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Versículos por capítulo */}
              <div>
                <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
                  Versículos dados por capítulo
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {getCapitulosCurso(inscripcionActiva.curso_id).length === 0 ? (
                    <div className="p-4 text-center text-sm text-slate-400">
                      Agrega capítulos al curso en la pestaña "Cursos y Capítulos".
                    </div>
                  ) : (
                    getCapitulosCurso(inscripcionActiva.curso_id).map((cap) => {
                      const val = Number(progresoDraft[cap.id] || 0)
                      const completo = val >= cap.total_versiculos
                      return (
                        <div
                          key={cap.id}
                          className={`flex items-center justify-between gap-2 px-4 py-2.5 text-sm ${
                            completo ? 'bg-emerald-50/50' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-700">Cap. {cap.numero}</span>
                            <span className="text-slate-500 text-xs block truncate">
                              {cap.titulo}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              min="0"
                              max={cap.total_versiculos}
                              disabled={soloLectura}
                              value={val}
                              onChange={(e) =>
                                setProgresoDraft({
                                  ...progresoDraft,
                                  [cap.id]: e.target.value,
                                })
                              }
                              className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-sm text-center"
                            />
                            <span className="text-xs text-slate-500">
                              / {cap.total_versiculos}
                            </span>
                            {!soloLectura && (
                              <button
                                type="button"
                                onClick={() =>
                                  setProgresoDraft({
                                    ...progresoDraft,
                                    [cap.id]: cap.total_versiculos,
                                  })
                                }
                                className="text-[11px] px-2 py-1 bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-700 rounded"
                                title="Marcar todos los versículos"
                              >
                                Todo
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInscripcionActiva(null)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                {soloLectura ? 'Cerrar' : 'Cancelar'}
              </button>
              {!soloLectura && (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save size={15} />
                  {saving ? 'Guardando...' : 'Guardar Progreso'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  )
}