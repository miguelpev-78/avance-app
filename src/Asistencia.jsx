import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabaseClient";
import {
  ClipboardCheck,
  Users,
  FileBarChart2,
  Plus,
  Check,
  X,
  Calendar,
  Save,
  Trash2,
  Search,
  Pencil,
  RotateCcw,
} from "lucide-react";
import Paginacion from "./Paginacion";

const POR_PAGINA = 10;

const SERVICIOS_BASE = [
  "Culto Domingo AM",
  "Culto Domingo PM",
  "Culto Miércoles",
  "Sociedad de Jóvenes",
];

// Helper para mostrar el nombre sin importar cómo se llame la columna en Supabase
const obtenerNombreMiembro = (m) => {
  if (!m) return "Sin nombre";
  if (m.nombre_completo) return m.nombre_completo;
  const nom = m.nombre || m.nombres || m.primer_nombre || "";
  const ape = m.apellido || m.apellidos || m.primer_apellido || "";
  const combinado = `${nom} ${ape}`.trim();
  if (combinado) return combinado;
  return m.email || m.correo || `Miembro (${String(m.id).slice(0, 6)})`;
};

const normalizar = (txt = "") =>
  String(txt)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const getHoy = () => new Date().toISOString().split("T")[0];

const CULTOS_INICIAL = () => ({
  fecha: getHoy(),
  servicio: "Culto Domingo AM",
  servicio_otro: "",
  varones: 0,
  mujeres: 0,
  ninos: 0,
  redes_sociales: 0,
  invitados_varones: 0,
  invitados_mujeres: 0,
  salvos: 0,
  bautismos: 0,
  notas: "",
});

const LISTA_INICIAL = () => ({
  fecha: getHoy(),
  tipo: "clase",
  clase_id: "",
  titulo: "",
  invitados_varones: 0,
  invitados_mujeres: 0,
  notas: "",
});

const ANUAL_INICIAL = () => ({
  fecha_corte: getHoy(),
  periodo: `${new Date().getFullYear()}`,
  cant_estudios_casas: 0,
  asistencia_estudios_casas: 0,
  iglesias_satelites: 0,
  asistencia_iglesias_satelites: 0,
  nuevas_iglesias: 0,
  asistencia_misiones_locales: 0,
  estudiantes_fuente_luz: 0,
  estudiantes_seminario: 0,
  estudiantes_instituto: 0,
  notas: "",
});

export default function Asistencia({
  iglesiaId,
  userRol = "admin",
  userId = null,
  tipoEstandar = "maestro",
  soloLectura = false,
}) {
  const rol = String(userRol).toLowerCase();
  const esCliente = soloLectura || rol === "cliente";
  const esEstandar = rol === "estandar" || rol === "maestro";
  const esUjier = esEstandar && String(tipoEstandar).toLowerCase() === "ujier";
  const esMaestro = esEstandar && !esUjier;

  // super_admin, admin, admin_iglesia y privilegiado pueden crear, editar y borrar todo
  const puedeGestionarTodo =
    !esCliente &&
    ["super_admin", "admin", "admin_iglesia", "privilegiado"].includes(rol);

  const puedeVerCultos = puedeGestionarTodo || esCliente || esUjier;
  const puedeVerListas = puedeGestionarTodo || esCliente || esMaestro;
  const puedeVerAnual = puedeGestionarTodo || esCliente;

  const tabInicial = puedeVerCultos ? "cultos" : "lista";
  const [tab, setTab] = useState(tabInicial); // 'cultos' | 'lista' | 'anual'
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  // Datos generales por iglesia
  const [iglesiaActivaId, setIglesiaActivaId] = useState(iglesiaId || "");
  const [iglesias, setIglesias] = useState([]);
  const [catalogoCultos, setCatalogoCultos] = useState([]);
  const [clases, setClases] = useState([]);
  const [miembros, setMiembros] = useState([]);
  const [miembrosDeClaseIds, setMiembrosDeClaseIds] = useState(null); // null = mostrar todos

  // Historiales
  const [historialCultos, setHistorialCultos] = useState([]);
  const [historialListas, setHistorialListas] = useState([]);
  const [historialAnual, setHistorialAnual] = useState([]);

  // Paginación de las 3 tablas
  const [paginaCultos, setPaginaCultos] = useState(1);
  const [paginaListas, setPaginaListas] = useState(1);
  const [paginaAnual, setPaginaAnual] = useState(1);

  // Form Cultos / Especiales + estado de edición
  const [nuevoCultoNombre, setNuevoCultoNombre] = useState("");
  const [showAddCulto, setShowAddCulto] = useState(false);
  const [editingCultoId, setEditingCultoId] = useState(null);
  const [cultoForm, setCultoForm] = useState(CULTOS_INICIAL());

  // Form Lista nominal (Clases y Reuniones) + estado de edición
  const [editingListaId, setEditingListaId] = useState(null);
  const [listaForm, setListaForm] = useState(LISTA_INICIAL());
  const [presentes, setPresentes] = useState({});
  const [busquedaMiembro, setBusquedaMiembro] = useState("");

  // Form Informe Anual
  const [anualForm, setAnualForm] = useState(ANUAL_INICIAL());

  // Asegura que el usuario siempre esté en una pestaña permitida para su rol
  useEffect(() => {
    if (tab === "cultos" && !puedeVerCultos) {
      setTab(puedeVerListas ? "lista" : "anual");
    } else if (tab === "lista" && !puedeVerListas) {
      setTab(puedeVerCultos ? "cultos" : "anual");
    } else if (tab === "anual" && !puedeVerAnual) {
      setTab(puedeVerCultos ? "cultos" : "lista");
    }
  }, [tab, puedeVerCultos, puedeVerListas, puedeVerAnual]);

  const flashMsg = (msg) => {
    setOkMsg(msg);
    setError("");
    setTimeout(() => setOkMsg(""), 3500);
  };

  // Cargar iglesia activa automáticamente desde la sesión
  useEffect(() => {
    const inicializarIglesia = async () => {
      if (iglesiaId) {
        setIglesiaActivaId(iglesiaId);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      const userIglesiaId =
        user?.app_metadata?.iglesia_id || user?.user_metadata?.iglesia_id;

      if (userIglesiaId) {
        setIglesiaActivaId(userIglesiaId);
        return;
      }

      const { data } = await supabase
        .from("iglesias")
        .select("id, nombre")
        .order("nombre");
      if (data && data.length > 0) {
        setIglesias(data);
        setIglesiaActivaId(data[0].id);
      }
    };

    inicializarIglesia();
  }, [iglesiaId]);

  const cargarDatos = async (idIglesia) => {
    if (!idIglesia) return;
    setLoading(true);
    setError("");
    try {
      const [
        resCatalogo,
        resClases,
        resMiembros,
        resCultos,
        resListas,
        resAnual,
      ] = await Promise.all([
        supabase
          .from("cultos_catalogo")
          .select("*")
          .eq("iglesia_id", idIglesia)
          .eq("activo", true)
          .order("created_at"),
        supabase
          .from("clases")
          .select("*")
          .eq("iglesia_id", idIglesia)
          .order("nombre"),
        supabase.from("miembros").select("*").eq("iglesia_id", idIglesia),
        supabase
          .from("cultos_asistencia")
          .select("*")
          .eq("iglesia_id", idIglesia)
          .order("fecha", { ascending: false }),
        supabase
          .from("sesiones_lista")
          .select("*, sesiones_lista_detalle(miembro_id, presente)")
          .eq("iglesia_id", idIglesia)
          .order("fecha", { ascending: false }),
        supabase
          .from("informes_anuales_datos")
          .select("*")
          .eq("iglesia_id", idIglesia)
          .order("fecha_corte", { ascending: false }),
      ]);

      if (resCatalogo.data) setCatalogoCultos(resCatalogo.data);
      if (resClases.data) setClases(resClases.data);
      if (resMiembros.data) {
        const ordenados = [...resMiembros.data].sort((a, b) =>
          obtenerNombreMiembro(a).localeCompare(obtenerNombreMiembro(b), "es")
        );
        setMiembros(ordenados);
      }
      if (resCultos.data) setHistorialCultos(resCultos.data);
      if (resListas.data) setHistorialListas(resListas.data);
      if (resAnual.data) setHistorialAnual(resAnual.data);
    } catch (e) {
      setError("Error cargando datos: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (iglesiaActivaId) {
      setPaginaCultos(1);
      setPaginaListas(1);
      setPaginaAnual(1);
      cargarDatos(iglesiaActivaId);
    }
  }, [iglesiaActivaId]);

  const opcionesServicios = useMemo(() => {
    if (catalogoCultos.length > 0) {
      return catalogoCultos.map((c) => c.nombre);
    }
    return SERVICIOS_BASE;
  }, [catalogoCultos]);

  // Admins, privilegiados y clientes ven todas las clases; el maestro solo las suyas
  const clasesVisibles = useMemo(() => {
    if (!esMaestro || !userId) return clases;
    return clases.filter((c) => c.maestro_id === userId);
  }, [clases, esMaestro, userId]);

  // Historial filtrado
  const historialListasVisible = useMemo(() => {
    if (!esMaestro) {
      if (listaForm.tipo === "clase" && listaForm.clase_id) {
        return historialListas.filter((s) => s.clase_id === listaForm.clase_id);
      }
      return historialListas;
    }

    const idsPermitidos = new Set(clasesVisibles.map((c) => c.id));
    return historialListas.filter(
      (s) => s.tipo === "clase" && idsPermitidos.has(s.clase_id)
    );
  }, [
    historialListas,
    esMaestro,
    clasesVisibles,
    listaForm.tipo,
    listaForm.clase_id,
  ]);

  useEffect(() => {
    setPaginaListas(1);
  }, [listaForm.tipo, listaForm.clase_id]);

  // Si el maestro solo tiene 1 clase asignada, se selecciona automáticamente
  useEffect(() => {
    if (
      listaForm.tipo === "clase" &&
      !listaForm.clase_id &&
      !editingListaId &&
      clasesVisibles.length === 1
    ) {
      setListaForm((prev) => ({ ...prev, clase_id: clasesVisibles[0].id }));
    }
  }, [listaForm.tipo, listaForm.clase_id, editingListaId, clasesVisibles]);

  // Filtrar miembros directamente usando miembros.clase_id
  useEffect(() => {
    if (listaForm.tipo !== "clase" || !listaForm.clase_id) {
      setMiembrosDeClaseIds(null);
      return;
    }
    const ids = miembros
      .filter((m) => m.clase_id === listaForm.clase_id)
      .map((m) => m.id);
    setMiembrosDeClaseIds(ids);
  }, [listaForm.tipo, listaForm.clase_id, miembros]);

  // Limpiar / cancelar formularios
  const limpiarCultoForm = () => {
    setEditingCultoId(null);
    setCultoForm({
      ...CULTOS_INICIAL(),
      servicio: opcionesServicios[0] || "Culto Domingo AM",
    });
    setError("");
  };

  const limpiarListaForm = () => {
    setEditingListaId(null);
    setListaForm(LISTA_INICIAL());
    setPresentes({});
    setBusquedaMiembro("");
    setMiembrosDeClaseIds(null);
    setError("");
  };

  const limpiarAnualForm = () => {
    setAnualForm(ANUAL_INICIAL());
    setError("");
  };

  const iniciarEdicionCulto = (registro) => {
    if (!puedeGestionarTodo) return;
    setEditingCultoId(registro.id);
    setCultoForm({
      fecha: registro.fecha || getHoy(),
      servicio: registro.servicio || "Culto Domingo AM",
      servicio_otro: registro.servicio_otro || "",
      varones: registro.varones ?? 0,
      mujeres: registro.mujeres ?? 0,
      ninos: registro.ninos ?? 0,
      redes_sociales: registro.redes_sociales ?? 0,
      invitados_varones: registro.invitados_varones ?? 0,
      invitados_mujeres: registro.invitados_mujeres ?? 0,
      salvos: registro.salvos ?? 0,
      bautismos: registro.bautismos ?? 0,
      notas: registro.notas || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const iniciarEdicionLista = (sesion) => {
    if (!puedeGestionarTodo) return;
    setEditingListaId(sesion.id);
    setListaForm({
      fecha: sesion.fecha || getHoy(),
      tipo: sesion.tipo || "clase",
      clase_id: sesion.clase_id || "",
      titulo: sesion.titulo || "",
      invitados_varones: sesion.invitados_varones ?? 0,
      invitados_mujeres: sesion.invitados_mujeres ?? 0,
      notas: sesion.notas || "",
    });

    const marcados = {};
    (sesion.sesiones_lista_detalle || []).forEach((d) => {
      if (d.presente !== false) marcados[d.miembro_id] = true;
    });
    setPresentes(marcados);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const agregarCultoCatalogo = async () => {
    if (!puedeGestionarTodo) return;
    const nombre = nuevoCultoNombre.trim();
    if (!nombre || !iglesiaActivaId) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("cultos_catalogo").insert({
        iglesia_id: iglesiaActivaId,
        nombre,
        activo: true,
      });
      if (err) throw err;
      setNuevoCultoNombre("");
      setShowAddCulto(false);
      await cargarDatos(iglesiaActivaId);
      setCultoForm((prev) => ({ ...prev, servicio: nombre }));
      flashMsg("Culto/evento agregado para esta iglesia.");
    } catch (e) {
      setError("Error agregando culto: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const guardarCulto = async (e) => {
    e.preventDefault();
    if (esCliente || !iglesiaActivaId) return;
    if (cultoForm.servicio === "Otros" && !cultoForm.servicio_otro.trim()) {
      setError("Especifica el nombre de la actividad en 'Otros'.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const matched = catalogoCultos.find((c) => c.nombre === cultoForm.servicio);
      const payload = {
        iglesia_id: iglesiaActivaId,
        culto_id: matched ? matched.id : null,
        fecha: cultoForm.fecha,
        servicio: cultoForm.servicio,
        servicio_otro:
          cultoForm.servicio === "Otros" ? cultoForm.servicio_otro.trim() : null,
        varones: Number(cultoForm.varones) || 0,
        mujeres: Number(cultoForm.mujeres) || 0,
        ninos: Number(cultoForm.ninos) || 0,
        redes_sociales: Number(cultoForm.redes_sociales) || 0,
        invitados_varones: Number(cultoForm.invitados_varones) || 0,
        invitados_mujeres: Number(cultoForm.invitados_mujeres) || 0,
        salvos: Number(cultoForm.salvos) || 0,
        bautismos: Number(cultoForm.bautismos) || 0,
        notas: cultoForm.notas.trim() || null,
      };

      if (editingCultoId) {
        if (!puedeGestionarTodo) {
          throw new Error("No tienes privilegios para editar registros.");
        }
        const { error: err } = await supabase
          .from("cultos_asistencia")
          .update(payload)
          .eq("id", editingCultoId)
          .eq("iglesia_id", iglesiaActivaId);
        if (err) throw err;
        flashMsg("Registro de culto actualizado.");
      } else {
        const { error: err } = await supabase
          .from("cultos_asistencia")
          .insert(payload);
        if (err) throw err;
        flashMsg("Asistencia de culto registrada.");
      }

      limpiarCultoForm();
      await cargarDatos(iglesiaActivaId);
    } catch (e) {
      setError("Error al guardar culto: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const guardarLista = async (e) => {
    e.preventDefault();
    if (esCliente || !iglesiaActivaId) return;

    let tituloFinal = listaForm.titulo.trim();
    if (listaForm.tipo === "clase") {
      if (!listaForm.clase_id) {
        setError("Selecciona una clase existente.");
        return;
      }
      const claseObj = clases.find((c) => c.id === listaForm.clase_id);
      tituloFinal = claseObj?.nombre || "Clase";
    } else if (!tituloFinal) {
      setError("Escribe el nombre de la reunión.");
      return;
    }

    const idsPresentes = Object.keys(presentes).filter((id) => presentes[id]);
    setSaving(true);
    setError("");
    try {
      let sesionId = editingListaId;
      const payload = {
        iglesia_id: iglesiaActivaId,
        fecha: listaForm.fecha,
        tipo: listaForm.tipo,
        clase_id: listaForm.tipo === "clase" ? listaForm.clase_id : null,
        titulo: tituloFinal,
        invitados_varones: Number(listaForm.invitados_varones) || 0,
        invitados_mujeres: Number(listaForm.invitados_mujeres) || 0,
        notas: listaForm.notas.trim() || null,
      };

      if (editingListaId) {
        if (!puedeGestionarTodo) {
          throw new Error("No tienes privilegios para editar listas.");
        }
        const { error: errUpd } = await supabase
          .from("sesiones_lista")
          .update(payload)
          .eq("id", editingListaId)
          .eq("iglesia_id", iglesiaActivaId);
        if (errUpd) throw errUpd;

        await supabase
          .from("sesiones_lista_detalle")
          .delete()
          .eq("sesion_id", editingListaId);
      } else {
        const { data: sesion, error: errSesion } = await supabase
          .from("sesiones_lista")
          .insert(payload)
          .select()
          .single();
        if (errSesion) throw errSesion;
        sesionId = sesion.id;
      }

      if (idsPresentes.length > 0) {
        const rows = idsPresentes.map((miembro_id) => ({
          sesion_id: sesionId,
          miembro_id,
          presente: true,
        }));
        const { error: errDet } = await supabase
          .from("sesiones_lista_detalle")
          .insert(rows);
        if (errDet) throw errDet;
      }

      const eraEdicion = !!editingListaId;
      limpiarListaForm();
      await cargarDatos(iglesiaActivaId);
      flashMsg(
        eraEdicion
          ? "Lista de asistencia actualizada."
          : "Lista de asistencia guardada."
      );
    } catch (e) {
      setError("Error al guardar lista: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const guardarAnual = async (e) => {
    e.preventDefault();
    if (!puedeGestionarTodo || !iglesiaActivaId) return;
    setSaving(true);
    setError("");
    try {
      const { error: err } = await supabase
        .from("informes_anuales_datos")
        .insert({
          iglesia_id: iglesiaActivaId,
          fecha_corte: anualForm.fecha_corte,
          periodo: anualForm.periodo.trim() || null,
          cant_estudios_casas: Number(anualForm.cant_estudios_casas) || 0,
          asistencia_estudios_casas:
            Number(anualForm.asistencia_estudios_casas) || 0,
          iglesias_satelites: Number(anualForm.iglesias_satelites) || 0,
          asistencia_iglesias_satelites:
            Number(anualForm.asistencia_iglesias_satelites) || 0,
          nuevas_iglesias: Number(anualForm.nuevas_iglesias) || 0,
          asistencia_misiones_locales:
            Number(anualForm.asistencia_misiones_locales) || 0,
          estudiantes_fuente_luz: Number(anualForm.estudiantes_fuente_luz) || 0,
          estudiantes_seminario: Number(anualForm.estudiantes_seminario) || 0,
          estudiantes_instituto: Number(anualForm.estudiantes_instituto) || 0,
          notas: anualForm.notas.trim() || null,
        });
      if (err) throw err;
      limpiarAnualForm();
      await cargarDatos(iglesiaActivaId);
      flashMsg("Datos de informe anual guardados.");
    } catch (e) {
      setError("Error al guardar datos anuales: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const eliminarRegistro = async (tabla, id) => {
    if (!puedeGestionarTodo) return;
    if (!window.confirm("¿Eliminar este registro?")) return;
    const { error: err } = await supabase.from(tabla).delete().eq("id", id);
    if (err) {
      setError("No se pudo eliminar: " + err.message);
    } else {
      if (tabla === "cultos_asistencia" && editingCultoId === id) {
        limpiarCultoForm();
      }
      if (tabla === "sesiones_lista" && editingListaId === id) {
        limpiarListaForm();
      }
      cargarDatos(iglesiaActivaId);
    }
  };

  const miembrosFiltrados = useMemo(() => {
    const base =
      listaForm.tipo === "clase" && miembrosDeClaseIds !== null
        ? miembros.filter((m) => miembrosDeClaseIds.includes(m.id))
        : miembros;

    const q = normalizar(busquedaMiembro.trim());
    if (!q) return base;
    return base.filter((m) =>
      normalizar(obtenerNombreMiembro(m)).includes(q)
    );
  }, [miembros, busquedaMiembro, listaForm.tipo, miembrosDeClaseIds]);

  const totalPresentes = Object.values(presentes).filter(Boolean).length;

  // Cálculos de paginación para las 3 tablas
  const totalPaginasCultos = Math.ceil(historialCultos.length / POR_PAGINA);
  const cultosPaginados = historialCultos.slice(
    (paginaCultos - 1) * POR_PAGINA,
    paginaCultos * POR_PAGINA
  );

  const totalPaginasListas = Math.ceil(
    historialListasVisible.length / POR_PAGINA
  );
  const listasPaginadas = historialListasVisible.slice(
    (paginaListas - 1) * POR_PAGINA,
    paginaListas * POR_PAGINA
  );

  const totalPaginasAnual = Math.ceil(historialAnual.length / POR_PAGINA);
  const anualPaginado = historialAnual.slice(
    (paginaAnual - 1) * POR_PAGINA,
    paginaAnual * POR_PAGINA
  );

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <ClipboardCheck className="w-7 h-7 text-indigo-600" />
            Asistencia
          </h1>
          <p className="text-sm text-slate-500">
            {esCliente
              ? "Consulta de historiales de asistencia (solo lectura)."
              : esUjier
              ? "Registro de asistencia para cultos, capilla y eventos."
              : esMaestro
              ? "Pasar lista de asistencia para clases y reuniones."
              : "Cultos, clases, reuniones y datos para informe anual."}
          </p>
        </div>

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
      </div>

      {/* Mensajes */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {okMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2.5 rounded-lg text-sm flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{okMsg}</span>
        </div>
      )}

      {/* Pestañas */}
      <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
        {puedeVerCultos && (
          <button
            onClick={() => setTab("cultos")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap flex items-center gap-2 transition ${
              tab === "cultos"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Calendar className="w-4 h-4" />
            Cultos / Especiales
          </button>
        )}

        {puedeVerListas && (
          <button
            onClick={() => setTab("lista")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap flex items-center gap-2 transition ${
              tab === "lista"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            Clases y Reuniones
          </button>
        )}

        {puedeVerAnual && (
          <button
            onClick={() => setTab("anual")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap flex items-center gap-2 transition ${
              tab === "anual"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <FileBarChart2 className="w-4 h-4" />
            Informe Anual
          </button>
        )}
      </div>

      {/* TAB 1: CULTOS / ESPECIALES */}
      {puedeVerCultos && tab === "cultos" && (
        <div className="space-y-6">
          {!esCliente && (
            <form
              onSubmit={guardarCulto}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-800">
                  {editingCultoId
                    ? "Editando Registro de Culto"
                    : "Registrar Culto o Actividad Especial"}
                </h2>
                {puedeGestionarTodo && (
                  <button
                    type="button"
                    onClick={() => setShowAddCulto((v) => !v)}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" />
                    Agregar culto a esta iglesia
                  </button>
                )}
              </div>

              {editingCultoId && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg text-xs">
                  Estás editando un registro existente. Haz los cambios necesarios
                  y presiona <strong>Actualizar Culto</strong> o{" "}
                  <strong>Cancelar</strong>.
                </div>
              )}

              {puedeGestionarTodo && showAddCulto && (
                <div className="flex gap-2 bg-indigo-50 p-3 rounded-lg">
                  <input
                    type="text"
                    placeholder="Ej. Culto Jueves, Sociedad de Damas..."
                    value={nuevoCultoNombre}
                    onChange={(e) => setNuevoCultoNombre(e.target.value)}
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                  />
                  <button
                    type="button"
                    onClick={agregarCultoCatalogo}
                    disabled={saving}
                    className="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
                  >
                    Guardar
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={cultoForm.fecha}
                    onChange={(e) =>
                      setCultoForm({ ...cultoForm, fecha: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Servicio o Actividad *
                  </label>
                  <select
                    value={cultoForm.servicio}
                    onChange={(e) =>
                      setCultoForm({ ...cultoForm, servicio: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {opcionesServicios.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    <option value="Otros">Otros</option>
                  </select>
                </div>
              </div>

              {cultoForm.servicio === "Otros" && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Especificar actividad *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Campaña evangelística, Vigilia..."
                    value={cultoForm.servicio_otro}
                    onChange={(e) =>
                      setCultoForm({
                        ...cultoForm,
                        servicio_otro: e.target.value,
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: "varones", label: "Varones" },
                  { key: "mujeres", label: "Mujeres" },
                  { key: "ninos", label: "Niños" },
                  { key: "redes_sociales", label: "Redes Sociales" },
                  { key: "invitados_varones", label: "Invitados (Varones)" },
                  { key: "invitados_mujeres", label: "Invitadas (Mujeres)" },
                  { key: "salvos", label: "Salvos" },
                  { key: "bautismos", label: "Bautismos" },
                ].map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={cultoForm[field.key]}
                      onChange={(e) =>
                        setCultoForm({
                          ...cultoForm,
                          [field.key]: e.target.value,
                        })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="text-sm text-slate-600">
                  Total en Capilla:{" "}
                  <strong className="text-slate-900">
                    {(Number(cultoForm.varones) || 0) +
                      (Number(cultoForm.mujeres) || 0) +
                      (Number(cultoForm.ninos) || 0)}
                  </strong>
                  {" · "}Invitados:{" "}
                  <strong className="text-slate-900">
                    {(Number(cultoForm.invitados_varones) || 0) +
                      (Number(cultoForm.invitados_mujeres) || 0)}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={limpiarCultoForm}
                    className="px-4 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {editingCultoId ? "Cancelar" : "Limpiar"}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    {saving
                      ? "Guardando..."
                      : editingCultoId
                      ? "Actualizar Culto"
                      : "Guardar Culto"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Historial Cultos */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-700 text-sm">
              Últimos cultos registrados
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2">Fecha</th>
                    <th className="px-4 py-2">Servicio</th>
                    <th className="px-4 py-2">V / M / N</th>
                    <th className="px-4 py-2">Inv. (V/M)</th>
                    <th className="px-4 py-2">Redes</th>
                    <th className="px-4 py-2">Salvos / Baut.</th>
                    {puedeGestionarTodo && (
                      <th className="px-4 py-2 text-right">Acciones</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historialCultos.length === 0 ? (
                    <tr>
                      <td
                        colSpan={puedeGestionarTodo ? 7 : 6}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        Aún no hay cultos registrados.
                      </td>
                    </tr>
                  ) : (
                    cultosPaginados.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {r.fecha}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-800">
                          {r.servicio === "Otros"
                            ? `Otros: ${r.servicio_otro || ""}`
                            : r.servicio}
                        </td>
                        <td className="px-4 py-2.5">
                          {r.varones} / {r.mujeres} / {r.ninos}
                        </td>
                        <td className="px-4 py-2.5">
                          {r.invitados_varones} / {r.invitados_mujeres}
                        </td>
                        <td className="px-4 py-2.5">{r.redes_sociales}</td>
                        <td className="px-4 py-2.5">
                          {r.salvos} / {r.bautismos}
                        </td>
                        {puedeGestionarTodo && (
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-3">
                            <button
                              onClick={() => iniciarEdicionCulto(r)}
                              className="text-indigo-600 hover:text-indigo-800"
                              title="Editar culto"
                            >
                              <Pencil className="w-4 h-4 inline" />
                            </button>
                            <button
                              onClick={() =>
                                eliminarRegistro("cultos_asistencia", r.id)
                              }
                              className="text-red-500 hover:text-red-700"
                              title="Eliminar culto"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Paginacion
              pagina={paginaCultos}
              totalPaginas={totalPaginasCultos}
              totalItems={historialCultos.length}
              porPagina={POR_PAGINA}
              onChange={setPaginaCultos}
            />
          </div>
        </div>
      )}

      {/* TAB 2: CLASES Y REUNIONES */}
      {puedeVerListas && tab === "lista" && (
        <div className="space-y-6">
          {!esCliente && (
            <form
              onSubmit={guardarLista}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-semibold text-slate-800">
                {editingListaId
                  ? "Editando Lista — Clases y Reuniones"
                  : "Pasar Lista — Clases y Reuniones"}
              </h2>

              {editingListaId && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg text-xs">
                  Estás editando una lista existente. Realiza los cambios y
                  presiona <strong>Actualizar Lista</strong> o{" "}
                  <strong>Cancelar</strong>.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={listaForm.fecha}
                    onChange={(e) =>
                      setListaForm({ ...listaForm, fecha: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tipo
                  </label>
                  <select
                    value={listaForm.tipo}
                    onChange={(e) =>
                      setListaForm({
                        ...listaForm,
                        tipo: e.target.value,
                        clase_id: "",
                        titulo: "",
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="clase">Clase (del módulo Clases)</option>
                    <option value="reunion">Reunión de equipo / ministerio</option>
                  </select>
                </div>

                {listaForm.tipo === "clase" ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Clase existente *
                    </label>
                    <select
                      value={listaForm.clase_id}
                      onChange={(e) =>
                        setListaForm({ ...listaForm, clase_id: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                      required
                    >
                      <option value="">Selecciona una clase...</option>
                      {clasesVisibles.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Nombre de la reunión *
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Reunión de líderes, Ensayo alabanza..."
                      value={listaForm.titulo}
                      onChange={(e) =>
                        setListaForm({ ...listaForm, titulo: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Invitados (Varones)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={listaForm.invitados_varones}
                    onChange={(e) =>
                      setListaForm({
                        ...listaForm,
                        invitados_varones: e.target.value,
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Invitadas (Mujeres)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={listaForm.invitados_mujeres}
                    onChange={(e) =>
                      setListaForm({
                        ...listaForm,
                        invitados_mujeres: e.target.value,
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Buscador y lista nominal */}
              <div className="space-y-2 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Buscar miembro..."
                      value={busquedaMiembro}
                      onChange={(e) => setBusquedaMiembro(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="text-sm text-slate-600">
                    Presentes marcados:{" "}
                    <strong className="text-indigo-600">{totalPresentes}</strong>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {miembrosFiltrados.length === 0 ? (
                    <div className="p-4 text-center text-sm text-slate-400">
                      No hay miembros para mostrar en esta clase.
                    </div>
                  ) : (
                    miembrosFiltrados.map((m) => {
                      const activo = !!presentes[m.id];
                      return (
                        <label
                          key={m.id}
                          className={`flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-slate-50 ${
                            activo ? "bg-indigo-50/60" : ""
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={activo}
                              onChange={() =>
                                setPresentes((prev) => ({
                                  ...prev,
                                  [m.id]: !prev[m.id],
                                }))
                              }
                              className="w-4 h-4 text-indigo-600 rounded"
                            />
                            <span className="text-sm font-medium text-slate-800">
                              {obtenerNombreMiembro(m)}
                            </span>
                          </div>
                          {(m.genero || m.sexo) && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              {m.genero || m.sexo}
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={limpiarListaForm}
                  className="px-4 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  {editingListaId ? "Cancelar" : "Limpiar"}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving
                    ? "Guardando..."
                    : editingListaId
                    ? "Actualizar Lista"
                    : "Guardar Lista"}
                </button>
              </div>
            </form>
          )}

          {/* Historial Listas */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-700 text-sm">
              Últimas listas registradas
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2">Fecha</th>
                    <th className="px-4 py-2">Tipo</th>
                    <th className="px-4 py-2">Clase / Reunión</th>
                    <th className="px-4 py-2">Miembros presentes</th>
                    <th className="px-4 py-2">Inv. (V/M)</th>
                    {puedeGestionarTodo && (
                      <th className="px-4 py-2 text-right">Acciones</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historialListasVisible.length === 0 ? (
                    <tr>
                      <td
                        colSpan={puedeGestionarTodo ? 6 : 5}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        Aún no hay listas registradas.
                      </td>
                    </tr>
                  ) : (
                    listasPaginadas.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">{s.fecha}</td>
                        <td className="px-4 py-2.5 capitalize">{s.tipo}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-800">
                          {s.titulo}
                        </td>
                        <td className="px-4 py-2.5">
                          {s.sesiones_lista_detalle?.length || 0}
                        </td>
                        <td className="px-4 py-2.5">
                          {s.invitados_varones} / {s.invitados_mujeres}
                        </td>
                        {puedeGestionarTodo && (
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-3">
                            <button
                              onClick={() => iniciarEdicionLista(s)}
                              className="text-indigo-600 hover:text-indigo-800"
                              title="Editar lista"
                            >
                              <Pencil className="w-4 h-4 inline" />
                            </button>
                            <button
                              onClick={() =>
                                eliminarRegistro("sesiones_lista", s.id)
                              }
                              className="text-red-500 hover:text-red-700"
                              title="Eliminar lista"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Paginacion
              pagina={paginaListas}
              totalPaginas={totalPaginasListas}
              totalItems={historialListasVisible.length}
              porPagina={POR_PAGINA}
              onChange={setPaginaListas}
            />
          </div>
        </div>
      )}

      {/* TAB 3: INFORME ANUAL */}
      {puedeVerAnual && tab === "anual" && (
        <div className="space-y-6">
          {!esCliente && (
            <form
              onSubmit={guardarAnual}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-semibold text-slate-800">
                Datos para Informe Anual
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fecha de corte
                  </label>
                  <input
                    type="date"
                    value={anualForm.fecha_corte}
                    onChange={(e) =>
                      setAnualForm({ ...anualForm, fecha_corte: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Período (ej. Enero 2026, Q1 2026)
                  </label>
                  <input
                    type="text"
                    value={anualForm.periodo}
                    onChange={(e) =>
                      setAnualForm({ ...anualForm, periodo: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { key: "cant_estudios_casas", label: "Cantidad de Estudios en Casas" },
                  { key: "asistencia_estudios_casas", label: "Asistencia de Estudios en Casas" },
                  { key: "iglesias_satelites", label: "Iglesias Satélites" },
                  { key: "asistencia_iglesias_satelites", label: "Asistencia de Iglesias Satélites" },
                  { key: "nuevas_iglesias", label: "Nuevas Iglesias" },
                  { key: "asistencia_misiones_locales", label: "Asistencia Misiones Locales" },
                  { key: "estudiantes_fuente_luz", label: "Estudiantes Fuente de Luz" },
                  { key: "estudiantes_seminario", label: "Estudiantes en Seminario" },
                  { key: "estudiantes_instituto", label: "Estudiantes en el Instituto" },
                ].map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={anualForm[field.key]}
                      onChange={(e) =>
                        setAnualForm({
                          ...anualForm,
                          [field.key]: e.target.value,
                        })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={limpiarAnualForm}
                  className="px-4 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  Limpiar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? "Guardando..." : "Guardar Datos Anuales"}
                </button>
              </div>
            </form>
          )}

          {/* Historial Informe Anual */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-700 text-sm">
              Registros periódicos guardados
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2">Fecha</th>
                    <th className="px-4 py-2">Período</th>
                    <th className="px-4 py-2">Est. Casas (Cant/Asist)</th>
                    <th className="px-4 py-2">Satélites</th>
                    <th className="px-4 py-2">Nuevas Igl.</th>
                    <th className="px-4 py-2">F. Luz / Sem. / Inst.</th>
                    {puedeGestionarTodo && (
                      <th className="px-4 py-2 text-right">Acción</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historialAnual.length === 0 ? (
                    <tr>
                      <td
                        colSpan={puedeGestionarTodo ? 7 : 6}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        Aún no hay registros de informe anual.
                      </td>
                    </tr>
                  ) : (
                    anualPaginado.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">{a.fecha_corte}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-800">
                          {a.periodo || "-"}
                        </td>
                        <td className="px-4 py-2.5">
                          {a.cant_estudios_casas} / {a.asistencia_estudios_casas}
                        </td>
                        <td className="px-4 py-2.5">
                          {a.iglesias_satelites} ({a.asistencia_iglesias_satelites})
                        </td>
                        <td className="px-4 py-2.5">{a.nuevas_iglesias}</td>
                        <td className="px-4 py-2.5">
                          {a.estudiantes_fuente_luz} / {a.estudiantes_seminario} /{" "}
                          {a.estudiantes_instituto}
                        </td>
                        {puedeGestionarTodo && (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              onClick={() =>
                                eliminarRegistro("informes_anuales_datos", a.id)
                              }
                              className="text-red-500 hover:text-red-700"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Paginacion
              pagina={paginaAnual}
              totalPaginas={totalPaginasAnual}
              totalItems={historialAnual.length}
              porPagina={POR_PAGINA}
              onChange={setPaginaAnual}
            />
          </div>
        </div>
      )}
    </div>
  );
}