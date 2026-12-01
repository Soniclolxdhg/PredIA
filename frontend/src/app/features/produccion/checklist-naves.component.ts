import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ErpDataService } from '../../core/services/erp-data.service';
import { AuthService } from '../../core/services/auth.service';
import { CostosApiService } from '../../core/services/costos-api.service';
import { ItemChecklist, Nave } from '../../core/models/erp.models';

interface EstadoChecklistDiario {
  trabajador_asignado: string;
  observaciones: string;
  items: ItemChecklist[];
}

const STORAGE_CHECKLIST_DIARIO_PREFIX = 'predia_checklist_diario_v1';
const STORAGE_CHECKLIST_HISTORIAL_KEY = 'predia_checklist_historial_v1';

/**
 * Componente de Checklist e Inspección de Naves en Terreno.
 * Permite supervisar físicamente el estado de los invernaderos por nave y día,
 * asignar tareas a trabajadores reales y mantener historial y pautas persistentes.
 */
@Component({
  selector: 'app-checklist-naves',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './checklist-naves.component.html'
})
export class ChecklistNavesComponent implements OnInit {
  readonly erpService = inject(ErpDataService);
  readonly authService = inject(AuthService);
  private readonly costosApi = inject(CostosApiService);

  readonly mensajeExito = signal<string | null>(null);
  readonly naveSeleccionada = signal<Nave | null>(null);
  readonly fechaSeleccionada = signal<string>(this.getHoyIso());
  readonly trabajadorAsignado = signal<string>('');
  readonly modalNuevaTarea = signal<boolean>(false);
  readonly cargandoTrabajadores = signal<boolean>(false);

  observacionesGenerales: string = '';

  // Datos para nueva tarea dinámica
  nuevaTareaTitulo: string = '';
  nuevaTareaCategoria: 'SANIDAD' | 'RIEGO' | 'ESTRUCTURA' | 'MANEJO' | 'BIOSEGURIDAD' = 'MANEJO';
  nuevaTareaDescripcion: string = '';

  // Nómina de trabajadores activos reales obtenidos desde Costos/Jornales
  readonly trabajadoresDisponibles = signal<string[]>([]);

  // Lista dinámica de puntos de supervisión de la nave y día activos
  readonly itemsChecklist = signal<ItemChecklist[]>(this.crearItemsBase());

  constructor() {
    effect(() => {
      const naves = this.erpService.naves();
      if (!this.naveSeleccionada() && naves.length > 0) {
        const primeraNave = naves[0];
        this.naveSeleccionada.set(primeraNave);
        this.cargarEstadoDiario(primeraNave.id_nave, this.fechaSeleccionada());
      }
    });
  }

  ngOnInit(): void {
    this.cargarHistorialPersistido();
    this.cargarTrabajadoresReales();
  }

  private getHoyIso(): string {
    const hoy = new Date();
    const y = hoy.getFullYear();
    const m = String(hoy.getMonth() + 1).padStart(2, '0');
    const d = String(hoy.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private crearItemsBase(): ItemChecklist[] {
    return [
      {
        id: 'SAN-01',
        categoria: 'SANIDAD',
        titulo: 'Monitoreo de Plagas Críticas',
        descripcion: 'Inspección de envés foliar: descartar presencia de mosquita blanca, trips, pulgones y ácaros.',
        estado: 'CONFORME'
      },
      {
        id: 'SAN-02',
        categoria: 'SANIDAD',
        titulo: 'Sanidad Fúngica y Bacteriológica',
        descripcion: 'Descartar focos activos de Botrytis cinerea, Oidio, Tizón o pudriciones basales en tallo y frutos.',
        estado: 'CONFORME'
      },
      {
        id: 'SAN-03',
        categoria: 'SANIDAD',
        titulo: 'Estado de Trampas Cromáticas',
        descripcion: 'Placas adhesivas amarillas (mosquitas) y azules (trips) limpias, activas y a la altura del dosel vegetal.',
        estado: 'CONFORME'
      },
      {
        id: 'RIE-01',
        categoria: 'RIEGO',
        titulo: 'Líneas de Goteo y Emisores',
        descripcion: 'Mangueras sin estrangulamientos y goteros autocompensados limpios, sin obturación de sales ni sarro.',
        estado: 'CONFORME'
      },
      {
        id: 'RIE-02',
        categoria: 'RIEGO',
        titulo: 'Presión Hidráulica y Estanqueidad',
        descripcion: 'Presión de servicio en cabezal uniforme y ausencia total de filtraciones o roturas en uniones y llaves.',
        estado: 'CONFORME'
      },
      {
        id: 'RIE-03',
        categoria: 'RIEGO',
        titulo: 'Humedad en Bulbo Húmedo / Camellón',
        descripcion: 'Humedad uniforme en el sustrato al tacto en los primeros 15 cm sin encharcamientos ni zonas resecas.',
        estado: 'CONFORME'
      },
      {
        id: 'EST-01',
        categoria: 'ESTRUCTURA',
        titulo: 'Integridad de Polietileno / Cubierta',
        descripcion: 'Plástico térmico tensado, limpio, sin perforaciones ni desgarros que permitan entrada de lluvia.',
        estado: 'CONFORME'
      },
      {
        id: 'EST-02',
        categoria: 'ESTRUCTURA',
        titulo: 'Mallas Laterales y Cortinas Cenitales',
        descripcion: 'Malla anti-áfidos intacta y cortinas mecánicas operativas con apertura y cierre suave para ventilación.',
        estado: 'CONFORME'
      },
      {
        id: 'MAN-01',
        categoria: 'MANEJO',
        titulo: 'Desbrote, Deshoje y Entutorado',
        descripcion: 'Poda de chupones laterales al día, hojas senescentes retiradas y plantas guiadas verticalmente con hilo tutor.',
        estado: 'CONFORME'
      },
      {
        id: 'BIO-01',
        categoria: 'BIOSEGURIDAD',
        titulo: 'Higiene de Pasillos y Pediluvios',
        descripcion: 'Pasillos libres de malezas y rastrojos; bandeja pediluvio de acceso con solución desinfectante activa.',
        estado: 'CONFORME'
      }
    ];
  }

  private cargarTrabajadoresReales(): void {
    this.cargandoTrabajadores.set(true);
    this.costosApi.listarTrabajadores().subscribe({
      next: (lista) => {
        const activos = (lista || [])
          .filter((t) => t.activo !== false)
          .map((t) => `${t.nombres} ${t.apellidos} (${t.cargo})`.replace(/\s+/g, ' ').trim());

        this.trabajadoresDisponibles.set(activos);

        if (activos.length > 0 && !this.trabajadorAsignado()) {
          this.trabajadorAsignado.set(activos[0]);
          this.guardarEstadoActualDiario();
        }
        this.cargandoTrabajadores.set(false);
      },
      error: (err) => {
        console.warn('⚠️ No se pudo cargar la nómina real de trabajadores:', err);
        this.cargandoTrabajadores.set(false);
      }
    });
  }

  private getStorageKeyDiario(idNave: number, fecha: string): string {
    return `${STORAGE_CHECKLIST_DIARIO_PREFIX}_${idNave}_${fecha}`;
  }

  private cargarEstadoDiario(idNave: number, fecha: string): void {
    try {
      const raw = localStorage.getItem(this.getStorageKeyDiario(idNave, fecha));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<EstadoChecklistDiario>;
        if (Array.isArray(parsed.items)) {
          this.itemsChecklist.set(parsed.items);
        } else {
          this.itemsChecklist.set(this.crearItemsBase());
        }
        this.observacionesGenerales = parsed.observaciones || '';
        const reales = this.trabajadoresDisponibles();
        this.trabajadorAsignado.set(parsed.trabajador_asignado || reales[0] || '');
        return;
      }
    } catch (e) {
      console.warn('⚠️ No se pudo leer checklist diario desde localStorage:', e);
    }

    this.itemsChecklist.set(this.crearItemsBase());
    this.observacionesGenerales = '';
    this.trabajadorAsignado.set(this.trabajadoresDisponibles()[0] || '');
  }

  private guardarEstadoActualDiario(): void {
    const nave = this.naveSeleccionada();
    if (!nave) return;

    const payload: EstadoChecklistDiario = {
      trabajador_asignado: this.trabajadorAsignado(),
      observaciones: this.observacionesGenerales,
      items: this.itemsChecklist()
    };

    try {
      localStorage.setItem(this.getStorageKeyDiario(nave.id_nave, this.fechaSeleccionada()), JSON.stringify(payload));
    } catch (e) {
      console.warn('⚠️ Error guardando checklist diario en localStorage:', e);
    }
  }

  private cargarHistorialPersistido(): void {
    if (this.erpService.inspecciones().length > 0) return;
    try {
      const raw = localStorage.getItem(STORAGE_CHECKLIST_HISTORIAL_KEY);
      if (raw) {
        const historial = JSON.parse(raw);
        if (Array.isArray(historial)) {
          this.erpService.inspecciones.set(historial);
        }
      }
    } catch (e) {
      console.warn('⚠️ No se pudo recuperar historial de inspecciones:', e);
    }
  }

  private persistirHistorial(): void {
    try {
      localStorage.setItem(STORAGE_CHECKLIST_HISTORIAL_KEY, JSON.stringify(this.erpService.inspecciones()));
    } catch (e) {
      console.warn('⚠️ Error guardando historial de inspecciones:', e);
    }
  }

  inicializarNaves(): void {
    console.log('📤 [POST /produccion/naves/sembrar] Sembrando naves desde Checklist...');
    this.erpService.sembrarNavesBase().subscribe({
      next: (res) => {
        console.log('📥 [POST /produccion/naves/sembrar] Respuesta recibida:', res);
        if (res.exito) {
          this.mensajeExito.set(res.mensaje);
        }
      }
    });
  }

  seleccionarNave(nave: Nave): void {
    this.guardarEstadoActualDiario();
    this.naveSeleccionada.set(nave);
    this.cargarEstadoDiario(nave.id_nave, this.fechaSeleccionada());
    this.mensajeExito.set(null);
  }

  cambiarFecha(nuevaFecha: string): void {
    if (!nuevaFecha) return;
    this.guardarEstadoActualDiario();
    this.fechaSeleccionada.set(nuevaFecha);
    const nave = this.naveSeleccionada();
    if (nave) {
      this.cargarEstadoDiario(nave.id_nave, nuevaFecha);
    }
  }

  cambiarTrabajadorAsignado(nombre: string): void {
    this.trabajadorAsignado.set(nombre);
    this.guardarEstadoActualDiario();
  }

  onObservacionesChange(texto: string): void {
    this.observacionesGenerales = texto;
    this.guardarEstadoActualDiario();
  }

  getVariedadNave(idNave: number): string {
    const ciclo = this.erpService.ciclos().find((c) => c.id_nave === idNave && c.estado === 'ACTIVO');
    return ciclo ? `${ciclo.variedad} (${ciclo.temporada})` : 'Sin ciclo activo';
  }

  cambiarEstadoItem(item: ItemChecklist, nuevoEstado: 'CONFORME' | 'OBSERVADO' | 'NO_CONFORME'): void {
    this.itemsChecklist.update((lista) =>
      lista.map((i) => (i.id === item.id ? { ...i, estado: nuevoEstado } : i))
    );
    this.guardarEstadoActualDiario();
  }

  marcarTodoConforme(): void {
    this.itemsChecklist.update((lista) =>
      lista.map((i) => ({ ...i, estado: 'CONFORME' }))
    );
    this.guardarEstadoActualDiario();
  }

  reiniciarPauta(): void {
    this.itemsChecklist.set(this.crearItemsBase());
    this.observacionesGenerales = '';
    this.guardarEstadoActualDiario();
  }

  // Métodos para agregar y sacar tareas dinámicamente
  abrirModalNuevaTarea(): void {
    this.nuevaTareaTitulo = '';
    this.nuevaTareaDescripcion = '';
    this.nuevaTareaCategoria = 'MANEJO';
    this.modalNuevaTarea.set(true);
  }

  cerrarModalNuevaTarea(): void {
    this.modalNuevaTarea.set(false);
  }

  confirmarAgregarTarea(): void {
    if (!this.nuevaTareaTitulo.trim()) return;

    const num = this.itemsChecklist().length + 1;
    const cat = this.nuevaTareaCategoria;
    const prefix = cat.substring(0, 3).toUpperCase();
    const id = `${prefix}-${num < 10 ? '0' + num : num}-${Date.now().toString().slice(-3)}`;

    const nueva: ItemChecklist = {
      id,
      categoria: cat,
      titulo: this.nuevaTareaTitulo.trim(),
      descripcion: this.nuevaTareaDescripcion.trim() || 'Verificación operativa en terreno.',
      estado: 'CONFORME'
    };

    this.itemsChecklist.update((lista) => [...lista, nueva]);
    this.guardarEstadoActualDiario();
    this.cerrarModalNuevaTarea();
    this.mensajeExito.set(`Tarea "${nueva.titulo}" añadida para esta nave y fecha.`);
    setTimeout(() => this.mensajeExito.set(null), 3000);
  }

  eliminarTarea(id: string): void {
    const item = this.itemsChecklist().find((i) => i.id === id);
    if (!item) return;

    const confirmacion = confirm(`¿Deseas eliminar la tarea "${item.titulo}" del checklist de este día?`);
    if (!confirmacion) return;

    this.itemsChecklist.update((lista) => lista.filter((i) => i.id !== id));
    this.guardarEstadoActualDiario();
    this.mensajeExito.set(`Tarea eliminada del checklist.`);
    setTimeout(() => this.mensajeExito.set(null), 3000);
  }

  totalConforme(): number {
    return this.itemsChecklist().filter((i) => i.estado === 'CONFORME').length;
  }

  totalObservado(): number {
    return this.itemsChecklist().filter((i) => i.estado === 'OBSERVADO').length;
  }

  totalNoConforme(): number {
    return this.itemsChecklist().filter((i) => i.estado === 'NO_CONFORME').length;
  }

  totalVerificados(): number {
    return this.itemsChecklist().filter((i) => i.estado !== 'PENDIENTE').length;
  }

  porcentajeCumplimiento(): number {
    const total = this.itemsChecklist().length;
    if (total === 0) return 100;
    const conforme = this.totalConforme();
    const observado = this.totalObservado();
    const puntaje = (conforme * 100) + (observado * 50);
    return Math.round(puntaje / total);
  }

  guardarInspeccion(): void {
    const nave = this.naveSeleccionada();
    if (!nave) return;

    const inspector = this.authService.currentUser()?.nombre_completo || 'Agrónomo de Terreno';
    const cumplimiento = this.porcentajeCumplimiento();
    const totalConf = this.totalConforme();
    const totalObs = this.totalObservado();
    const totalNoConf = this.totalNoConforme();

    let estadoGen: 'APROBADO' | 'CON_OBSERVACIONES' | 'CRITICO' = 'APROBADO';
    if (totalNoConf > 0 || cumplimiento < 70) {
      estadoGen = 'CRITICO';
    } else if (totalObs > 0 || cumplimiento < 90) {
      estadoGen = 'CON_OBSERVACIONES';
    }

    const ahora = new Date();
    const horaStr = ahora.toTimeString().substring(0, 5);
    const fechaStr = `${this.fechaSeleccionada()} ${horaStr}`;
    const responsable = this.trabajadorAsignado() || 'Sin asignar';

    this.erpService.registrarInspeccion({
      id_nave: nave.id_nave,
      codigo_nave: nave.codigo_nave,
      nombre_nave: nave.nombre,
      variedad_cultivo: this.getVariedadNave(nave.id_nave),
      fecha_inspeccion: fechaStr,
      inspector,
      porcentaje_cumplimiento: cumplimiento,
      estado_general: estadoGen,
      observaciones: this.observacionesGenerales
        ? `${this.observacionesGenerales} (Responsable: ${responsable})`
        : `Responsable: ${responsable}`,
      total_conforme: totalConf,
      total_observado: totalObs,
      total_no_conforme: totalNoConf
    });

    this.guardarEstadoActualDiario();
    this.persistirHistorial();

    this.mensajeExito.set(
      `Inspección de ${nave.nombre} (${this.fechaSeleccionada()}) guardada exitosamente (${cumplimiento}% cumplimiento).`
    );

    setTimeout(() => {
      this.mensajeExito.set(null);
    }, 5000);
  }

  getClaseEstadoNave(estado: string): string {
    switch (estado) {
      case 'EN_CULTIVO':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'DISPONIBLE':
        return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'MANTENCION':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  }

  getClaseCardNave(estado: string, seleccionada: boolean): string {
    if (seleccionada) {
      switch (estado) {
        case 'EN_CULTIVO':
          return 'bg-emerald-700 text-white border-emerald-800 shadow-md ring-2 ring-emerald-500/50';
        case 'DISPONIBLE':
          return 'bg-orange-600 text-white border-orange-700 shadow-md ring-2 ring-orange-400/50';
        case 'MANTENCION':
          return 'bg-rose-700 text-white border-rose-800 shadow-md ring-2 ring-rose-500/50';
        default:
          return 'bg-slate-800 text-white border-slate-900 shadow-md ring-2 ring-slate-500/40';
      }
    }

    switch (estado) {
      case 'EN_CULTIVO':
        return 'bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100/70 border-emerald-200';
      case 'DISPONIBLE':
        return 'bg-orange-50/70 text-orange-950 hover:bg-orange-100/70 border-orange-200';
      case 'MANTENCION':
        return 'bg-rose-50/70 text-rose-950 hover:bg-rose-100/70 border-rose-200';
      default:
        return 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200';
    }
  }

  getBadgeEstadoGeneral(estado: string): string {
    switch (estado) {
      case 'APROBADO': return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'CON_OBSERVACIONES': return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'CRITICO': return 'bg-rose-100 text-rose-800 border-rose-300';
      default: return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  }

  getClaseContenedorItem(estado: 'CONFORME' | 'OBSERVADO' | 'NO_CONFORME' | 'PENDIENTE'): string {
    switch (estado) {
      case 'CONFORME':
        return 'bg-white border-slate-200 hover:border-emerald-300';
      case 'OBSERVADO':
        return 'bg-amber-50/70 border-amber-300';
      case 'NO_CONFORME':
        return 'bg-rose-50/80 border-rose-300';
      default:
        return 'bg-slate-50 border-slate-200';
    }
  }

  getClaseCategoria(categoria: 'SANIDAD' | 'RIEGO' | 'ESTRUCTURA' | 'MANEJO' | 'BIOSEGURIDAD'): string {
    switch (categoria) {
      case 'SANIDAD':
        return 'bg-emerald-100 text-emerald-800';
      case 'RIEGO':
        return 'bg-blue-100 text-blue-800';
      case 'ESTRUCTURA':
        return 'bg-slate-200 text-slate-800';
      case 'MANEJO':
        return 'bg-purple-100 text-purple-800';
      case 'BIOSEGURIDAD':
        return 'bg-amber-100 text-amber-800';
    }
  }
}
