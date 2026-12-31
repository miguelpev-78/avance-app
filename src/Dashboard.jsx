import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Users,
  Sparkles,
  HeartHandshake,
  BookOpen,
  GraduationCap,
} from 'lucide-react';
import { supabase } from '../supabaseClient';

export default function Dashboard({
  iglesiaId = '',          // UUID de iglesia filtrada (vacío = todas en super_admin)
  anio = 2026,             // Año seleccionado en el filtro superior
  onNavigate = () => {},   // Función para ir a 'ministerios' | 'clases' | 'fuente-luz'
}) {
  const [loading, setLoading] = useState(true);
  const [cultos, setCultos] = useState([]);
  const [miembros, setMiembros] = useState([]);
  const [ministerios, setMinisterios] = useState([]);
  const [servidores, setServidores] = useState([]);
  const [clases, setClases] = useState([]);
  const [cursosFL, setCursosFL] = useState([]);
  const [inscripcionesFL, setInscripcionesFL] = useState([]);

  useEffect(() => {
    let active = true;

    async function cargarDatos() {
      setLoading(true);

      const aplicarFiltroIglesia = (query, columna = 'iglesia_id') => {
        if (iglesiaId) {
          return query.eq(columna, iglesiaId);
        }
        return query;
      };

      const [
        cultosRes,
        miembrosRes,
        ministeriosRes,
        servidoresRes,
        clasesRes,
        cursosRes,
        inscripcionesRes,
      ] = await Promise.all([
        aplicarFiltroIglesia(supabase.from('cultos_asistencia').select('*')),
        aplicarFiltroIglesia(supabase.from('miembros').select('id, iglesia_id, clase_id, activo')),
        aplicarFiltroIglesia(supabase.from('ministerios').select('id, iglesia_id, activo')),
        aplicarFiltroIglesia(supabase.from('ministerio_miembros').select('id, iglesia_id, miembro_id')),
        aplicarFiltroIglesia(supabase.from('clases').select('id, iglesia_id, activo')),
        iglesiaId
          ? supabase
              .from('fuente_luz_cursos')
              .select('id, iglesia_id')
              .or(`iglesia_id.eq.${iglesiaId},iglesia_id.is.null`)
          : supabase.from('fuente_luz_cursos').select('id, iglesia_id'),
        aplicarFiltroIglesia(supabase.from('fuente_luz_inscripciones').select('id, iglesia_id, miembro_id')),
      ]);

      if (!active) return;

      setCultos(cultosRes.data || []);
      setMiembros(miembrosRes.data || []);
      setMinisterios(ministeriosRes.data || []);
      setServidores(servidoresRes.data || []);
      setClases(clasesRes.data || []);
      setCursosFL(cursosRes.data || []);
      setInscripcionesFL(inscripcionesRes.data || []);
      setLoading(false);
    }

    cargarDatos();
    return () => {
      active = false;
    };
  }, [iglesiaId, anio]);

  const metricas = useMemo(() => {
    const anioNum = Number(anio) || 2026;
    const anioAnterior = anioNum - 1;

    const cultosAnio = cultos.filter((c) => {
      if (!c.fecha) return false;
      return new Date(`${c.fecha}T00:00:00`).getFullYear() === anioNum;
    });

    const cultosAnterior = cultos.filter((c) => {
      if (!c.fecha) return false;
      return new Date(`${c.fecha}T00:00:00`).getFullYear() === anioAnterior;
    });

    const totalCulto = (fila) =>
      (Number(fila.varones) || 0) +
      (Number(fila.mujeres) || 0) +
      (Number(fila.ninos) || 0);

    const asistenciaAnio = cultosAnio.reduce((acc, f) => acc + totalCulto(f), 0);
    const asistenciaAnterior = cultosAnterior.reduce((acc, f) => acc + totalCulto(f), 0);

    const hombres = cultosAnio.reduce((acc, f) => acc + (Number(f.varones) || 0), 0);
    const mujeres = cultosAnio.reduce((acc, f) => acc + (Number(f.mujeres) || 0), 0);
    const ninos = cultosAnio.reduce((acc, f) => acc + (Number(f.ninos) || 0), 0);

    const salvos = cultosAnio.reduce((acc, f) => acc + (Number(f.salvos) || 0), 0);
    const bautismos = cultosAnio.reduce((acc, f) => acc + (Number(f.bautismos) || 0), 0);

    const promedio =
      cultosAnio.length > 0 ? (asistenciaAnio / cultosAnio.length).toFixed(1) : '0.0';

    const miembrosActivos = miembros.filter((m) => m.activo !== false).length;
    const miembrosConClase = miembros.filter((m) => Boolean(m.clase_id)).length;

    const servidoresUnicos = new Set(servidores.map((s) => s.miembro_id)).size;
    const alumnosUnicos = new Set(inscripcionesFL.map((i) => i.miembro_id)).size;

    return {
      anioNum,
      anioAnterior,
      asistenciaAnio,
      asistenciaAnterior,
      registrosCount: cultosAnio.length,
      promedio,
      hombres,
      mujeres,
      ninos,
      salvos,
      bautismos,
      alcance: salvos + bautismos,
      miembrosActivos,
      totalMinisterios: ministerios.length,
      servidoresUnicos,
      totalClases: clases.length,
      miembrosConClase,
      totalCursosFL: cursosFL.length,
      alumnosUnicos,
    };
  }, [cultos, miembros, ministerios, servidores, clases, cursosFL, inscripcionesFL, anio]);

  return (
    <div className="space-y-6">
      {/* Tarjetas KPI superiores */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>ASISTENCIA ({metricas.anioNum})</span>
            <Calendar className="h-4 w-4 text-indigo-600" />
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

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>ACUMULADO ANUAL ({metricas.anioNum})</span>
            <Calendar className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.asistenciaAnio}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {metricas.anioAnterior}: {metricas.asistenciaAnterior}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>MIEMBROS ACTIVOS ({metricas.anioNum})</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.miembrosActivos}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Sirviendo en ministerios: {metricas.servidoresUnicos}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>ALCANCE ({metricas.anioNum})</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? '—' : metricas.alcance}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Salvos: {metricas.salvos} · Bautismos: {metricas.bautismos}
          </div>
        </div>
      </div>

      {/* Tarjetas inferiores: solo totales */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
              <HeartHandshake className="h-4 w-4" />
              <span>Ministerios</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ministerios')}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Ver módulo
            </button>
          </div>
          <div className="mt-5 flex items-baseline justify-between border-t border-slate-100 pt-4">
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

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
              <BookOpen className="h-4 w-4" />
              <span>Clases</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('clases')}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Ver módulo
            </button>
          </div>
          <div className="mt-5 flex items-baseline justify-between border-t border-slate-100 pt-4">
            <div>
              <p className="text-xs text-slate-500">Total clases</p>
              <p className="text-3xl font-bold text-slate-900">
                {loading ? '—' : metricas.totalClases}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Total miembros</p>
              <p className="text-xl font-semibold text-slate-700">
                {loading ? '—' : metricas.miembrosConClase}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-700">
              <GraduationCap className="h-4 w-4" />
              <span>Cursos (Fuente de Luz)</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fuente-luz')}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Ver módulo
            </button>
          </div>
          <div className="mt-5 flex items-baseline justify-between border-t border-slate-100 pt-4">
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
      </div>
    </div>
  );
}