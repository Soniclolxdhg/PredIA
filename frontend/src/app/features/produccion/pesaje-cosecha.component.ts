import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, FormsModule, Validators } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { ErpDataService } from '../../core/services/erp-data.service';
import { AuthService } from '../../core/services/auth.service';
import { ProduccionApiService } from '../../core/services/produccion.service';
import { Cosecha } from '../../core/models/erp.models';
import { CrearCosechaDto } from '../../core/models/dtos';

const STORAGE_PESAJE_CALIDADES_KEY = 'predia_pesaje_calidades_v1';
const STORAGE_PESAJE_LABELS_KEY = 'predia_pesaje_custom_labels_v1';

/**
 * Componente: Pesaje de Cosecha al Pie de Nave
 * Captura los kilos netos pesados en báscula al momento de cosechar en el invernadero,
 * clasifica la producción con categorías persistentes, sincroniza con backend
 * y muestra el total cosechado desglosado por Nave y por Ciclo de cultivo.
 */
@Component({
  selector: 'app-pesaje-cosecha',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './pesaje-cosecha.component.html'
})
export class PesajeCosechaComponent implements OnInit {
  readonly erpService = inject(ErpDataService);
  readonly authService = inject(AuthService);
  private readonly produccionApi = inject(ProduccionApiService);
  private readonly fb = inject(FormBuilder);

  readonly mensajeExito = signal<string | null>(null);
  readonly mensajeError = signal<string | null>(null);
  readonly cargandoCosechas = signal<boolean>(false);

  // Calidades base oficiales soportadas por el backend
  readonly calidadesBase: string[] = ['PRIMERA', 'SEGUNDA', 'DESCARTE'];

  // Lista dinámica persistente de calidades
  readonly calidades = signal<string[]>([...this.calidadesBase]);
  readonly nuevaCalidadTexto = signal<string>('');
  readonly calidadEditando = signal<string | null>(null);
  readonly calidadEditTexto = signal<string>('');

  // Filtro opcional por Nave para el formulario y tabla
  readonly naveFormId = signal<string>('');
  readonly filtroNaveTablaId = signal<string>('TODAS');
  private ciclosCargadosKey = '';

  // Formulario reactivo para la captura del pesaje
  readonly cosechaForm: FormGroup = this.fb.group({
    id_nave: [''],
    id_ciclo: ['', [Validators.required]],
    fecha_cosecha: [new Date().toISOString().split('T')[0], [Validators.required]],
    kilos_netos: [null, [Validators.required, Validators.min(0.1)]],
    calidad_grado: ['PRIMERA', [Validators.required]]
  });

  readonly ciclosActivosFiltrados = computed(() => {
    const idNave = Number(this.naveFormId());
    const activos = this.erpService.ciclosActivos();
    if (!idNave) return activos;
    return activos.filter((c) => c.id_nave === idNave);
  });

  readonly cosechasFiltradas = computed(() => {
    const filtroNave = this.filtroNaveTablaId();
    const cosechas = this.erpService.cosechas();
    if (filtroNave === 'TODAS') return cosechas;

    const ciclos = this.erpService.ciclos();
    return cosechas.filter((c) => {
      const ciclo = ciclos.find((ci) => ci.id_ciclo === c.id_ciclo);
      return ciclo && String(ciclo.id_nave) === filtroNave;
    });
  });

  constructor() {
    effect(() => {
      const ciclos = this.erpService.ciclos();
      if (ciclos.length > 0) {
        const key = ciclos.map((c) => c.id_ciclo).join(',');
        if (key !== this.ciclosCargadosKey) {
          this.ciclosCargadosKey = key;
          this.cargarCosechasDesdeBackend(ciclos.map((c) => c.id_ciclo));
        }

        if (!this.cosechaForm.get('id_ciclo')?.value) {
          const primerActivo = ciclos.find((c) => c.estado === 'ACTIVO');
          if (primerActivo) {
            this.naveFormId.set(String(primerActivo.id_nave));
            this.cosechaForm.patchValue({
              id_nave: String(primerActivo.id_nave),
              id_ciclo: String(primerActivo.id_ciclo)
            });
          }
        }
      }
    });
  }

  ngOnInit(): void {
    this.cargarCalidadesPersistidas();
  }

  private cargarCalidadesPersistidas(): void {
    try {
      const raw = localStorage.getItem(STORAGE_PESAJE_CALIDADES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Garantizar que las calidades base estén incluidas
          const combinadas = [...new Set([...parsed.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean)])];
          for (const base of this.calidadesBase) {
            if (!combinadas.includes(base)) {
              combinadas.push(base);
            }
          }
          this.calidades.set(combinadas);
        }
      }
    } catch (e) {
      console.warn('⚠️ No se pudieron leer las categorías de calidad guardadas:', e);
    }
  }

  private persistirCalidades(lista: string[]): void {
    try {
      localStorage.setItem(STORAGE_PESAJE_CALIDADES_KEY, JSON.stringify(lista));
    } catch (e) {
      console.warn('⚠️ Error guardando categorías de calidad:', e);
    }
  }

  private leerMapaEtiquetasCustom(): Record<string, string> {
    try {
      const raw = localStorage.getItem(STORAGE_PESAJE_LABELS_KEY);
      if (raw) {
        return JSON.parse(raw) || {};
      }
    } catch {
      // ignorar
    }
    return {};
  }

  private guardarEtiquetaCustom(idCosecha: number, etiqueta: string): void {
    const mapa = this.leerMapaEtiquetasCustom();
    mapa[String(idCosecha)] = etiqueta;
    try {
      localStorage.setItem(STORAGE_PESAJE_LABELS_KEY, JSON.stringify(mapa));
    } catch {
      // ignorar
    }
  }

  cargarCosechasDesdeBackend(idsCiclos?: number[]): void {
    const ids = idsCiclos && idsCiclos.length > 0
      ? idsCiclos
      : this.erpService.ciclos().map((c) => c.id_ciclo);

    if (ids.length === 0) return;

    this.cargandoCosechas.set(true);
    const etiquetasCustom = this.leerMapaEtiquetasCustom();

    forkJoin(
      ids.map((id) =>
        this.produccionApi.listarCosechasPorCiclo(id).pipe(catchError(() => of([])))
      )
    ).subscribe({
      next: (listas) => {
        const todas = listas
          .flat()
          .map((item) => this.normalizarCosechaApi(item, etiquetasCustom))
          .sort((a, b) => b.fecha_cosecha.localeCompare(a.fecha_cosecha) || b.id_cosecha - a.id_cosecha);

        this.erpService.cosechas.set(todas);
        this.cargandoCosechas.set(false);
      },
      error: () => {
        this.cargandoCosechas.set(false);
      }
    });
  }

  private normalizarCosechaApi(c: any, etiquetasCustom: Record<string, string>): Cosecha {
    const idCosecha = Number(c.idCosecha ?? c.id_cosecha ?? 0);
    const fechaRaw = c.fechaCosecha ?? c.fecha_cosecha ?? '';
    const fechaIso = fechaRaw ? new Date(fechaRaw).toISOString().split('T')[0] : '';
    const calidadBackend = String(c.calidadGrado ?? c.calidad_grado ?? 'PRIMERA');
    const calidadFinal = etiquetasCustom[String(idCosecha)] || calidadBackend;

    return {
      id_cosecha: idCosecha,
      id_ciclo: Number(c.idCiclo ?? c.id_ciclo ?? 0),
      fecha_cosecha: fechaIso,
      kilos_netos: Number(c.kilosNetos ?? c.kilos_netos ?? 0),
      calidad_grado: calidadFinal as any,
      kilos_disponibles_venta: Number(c.kilosDisponiblesVenta ?? c.kilos_disponibles_venta ?? 0),
      id_usuario_pesaje: Number(c.idUsuarioPesaje ?? c.id_usuario_pesaje ?? 0)
    };
  }

  onNaveFormChange(idNaveStr: string): void {
    this.naveFormId.set(idNaveStr);
    if (!idNaveStr) return;
    const idNave = Number(idNaveStr);
    const cicloActivo = this.erpService.ciclosActivos().find((c) => c.id_nave === idNave);
    this.cosechaForm.patchValue({
      id_ciclo: cicloActivo ? String(cicloActivo.id_ciclo) : ''
    });
  }

  onCicloFormChange(idCicloStr: string): void {
    const idCiclo = Number(idCicloStr);
    const ciclo = this.erpService.ciclos().find((c) => c.id_ciclo === idCiclo);
    if (ciclo) {
      this.naveFormId.set(String(ciclo.id_nave));
      this.cosechaForm.patchValue({ id_nave: String(ciclo.id_nave) }, { emitEvent: false });
    }
  }

  getNombreNavePorId(idNave: number): string {
    const nave = this.erpService.naves().find((n) => n.id_nave === idNave);
    return nave ? nave.nombre : `Nave #${idNave}`;
  }

  getNombreNavePorCiclo(idCiclo: number): string {
    const ciclo = this.erpService.ciclos().find((c) => c.id_ciclo === idCiclo);
    if (!ciclo) return 'Invernadero';
    return this.getNombreNavePorId(ciclo.id_nave);
  }

  /**
   * Suma la totalidad de kilos cosechados en la temporada actual
   */
  get totalKgTemporada(): number {
    return this.erpService.cosechas().reduce((acc, c) => acc + c.kilos_netos, 0);
  }

  /**
   * Desglose del total cosechado agrupado por Nave
   */
  readonly desglosePorNave = computed(() => {
    const cosechas = this.erpService.cosechas();
    const ciclos = this.erpService.ciclos();
    const naves = this.erpService.naves();
    const mapa = new Map<number, { idNave: number; nombreNave: string; totalKg: number; lotes: number }>();

    for (const c of cosechas) {
      const ciclo = ciclos.find((ci) => ci.id_ciclo === c.id_ciclo);
      const idNave = ciclo?.id_nave ?? 0;
      const naveObj = naves.find((n) => n.id_nave === idNave);
      const nombreNave = naveObj?.nombre || (idNave ? `Nave #${idNave}` : 'Sin nave');

      if (!mapa.has(idNave)) {
        mapa.set(idNave, { idNave, nombreNave, totalKg: 0, lotes: 0 });
      }
      const entry = mapa.get(idNave)!;
      entry.totalKg += c.kilos_netos;
      entry.lotes += 1;
    }

    return Array.from(mapa.values()).sort((a, b) => b.totalKg - a.totalKg);
  });

  /**
   * Desglose del total cosechado por ciclo de cultivo y verdura plantada
   */
  readonly desgloseCosechas = computed(() => {
    const cosechas = this.erpService.cosechas();
    const ciclos = this.erpService.ciclos();
    const mapa = new Map<number, { cicloId: number; variedad: string; nave: string; totalKg: number }>();

    for (const c of cosechas) {
      const ciclo = ciclos.find((ci) => ci.id_ciclo === c.id_ciclo);
      const variedad = ciclo?.variedad || 'Cultivo Agrícola';
      const nave = ciclo ? this.getNombreNavePorId(ciclo.id_nave) : 'Invernadero';
      if (!mapa.has(c.id_ciclo)) {
        mapa.set(c.id_ciclo, { cicloId: c.id_ciclo, variedad, nave, totalKg: 0 });
      }
      mapa.get(c.id_ciclo)!.totalKg += c.kilos_netos;
    }

    return Array.from(mapa.values());
  });

  esCalidadBase(cal: string): boolean {
    return this.calidadesBase.includes(cal);
  }

  /**
   * Agrega una categoría de calidad personalizada y la persiste en localStorage
   */
  agregarCalidad(): void {
    const nueva = this.nuevaCalidadTexto().trim().toUpperCase();
    if (!nueva) return;

    if (!this.calidades().includes(nueva)) {
      const sinDescarte = this.calidades().filter((c) => c !== 'DESCARTE');
      sinDescarte.push(nueva);
      sinDescarte.push('DESCARTE');
      this.calidades.set(sinDescarte);
      this.persistirCalidades(sinDescarte);
      this.cosechaForm.patchValue({ calidad_grado: nueva });
    } else {
      this.cosechaForm.patchValue({ calidad_grado: nueva });
    }
    this.nuevaCalidadTexto.set('');
  }

  iniciarEdicionCalidad(cal: string): void {
    if (this.esCalidadBase(cal)) return;
    this.calidadEditando.set(cal);
    this.calidadEditTexto.set(cal);
  }

  cancelarEdicionCalidad(): void {
    this.calidadEditando.set(null);
    this.calidadEditTexto.set('');
  }

  guardarEdicionCalidad(): void {
    const original = this.calidadEditando();
    const nuevoNombre = this.calidadEditTexto().trim().toUpperCase();
    if (!original || !nuevoNombre) return;

    if (nuevoNombre !== original && this.calidades().includes(nuevoNombre)) {
      this.mensajeError.set(`Ya existe una categoría llamada "${nuevoNombre}".`);
      return;
    }

    const actualizada = this.calidades().map((c) => (c === original ? nuevoNombre : c));
    this.calidades.set(actualizada);
    this.persistirCalidades(actualizada);

    // Actualizar etiqueta personalizada guardada en historial local
    const mapa = this.leerMapaEtiquetasCustom();
    let huboCambios = false;
    for (const key of Object.keys(mapa)) {
      if (mapa[key] === original) {
        mapa[key] = nuevoNombre;
        huboCambios = true;
      }
    }
    if (huboCambios) {
      localStorage.setItem(STORAGE_PESAJE_LABELS_KEY, JSON.stringify(mapa));
      this.erpService.cosechas.update((lista) =>
        lista.map((c) => (c.calidad_grado === (original as any) ? { ...c, calidad_grado: nuevoNombre as any } : c))
      );
    }

    if (this.cosechaForm.get('calidad_grado')?.value === original) {
      this.cosechaForm.patchValue({ calidad_grado: nuevoNombre });
    }

    this.cancelarEdicionCalidad();
  }

  eliminarCalidad(cal: string): void {
    if (this.esCalidadBase(cal)) return;
    if (!confirm(`¿Eliminar la categoría personalizada "${cal}"?`)) return;

    const filtrada = this.calidades().filter((c) => c !== cal);
    this.calidades.set(filtrada);
    this.persistirCalidades(filtrada);

    if (this.cosechaForm.get('calidad_grado')?.value === cal) {
      this.cosechaForm.patchValue({ calidad_grado: 'PRIMERA' });
    }
    if (this.calidadEditando() === cal) {
      this.cancelarEdicionCalidad();
    }
  }

  getBotonCalidadActivo(cal: string): string {
    switch (cal) {
      case 'PRIMERA': return 'bg-emerald-700 text-white border-emerald-800 font-bold';
      case 'SEGUNDA': return 'bg-amber-600 text-white border-amber-700 font-bold';
      case 'DESCARTE': return 'bg-rose-700 text-white border-rose-800 font-bold';
      default: return 'bg-purple-700 text-white border-purple-800 font-bold';
    }
  }

  getBadgeCalidad(cal: string): string {
    switch (cal) {
      case 'PRIMERA': return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'SEGUNDA': return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'DESCARTE': return 'bg-rose-50 text-rose-800 border-rose-200';
      default: return 'bg-purple-50 text-purple-800 border-purple-200';
    }
  }

  onSubmitCosecha(): void {
    if (this.cosechaForm.invalid) return;
    this.mensajeError.set(null);

    const val = this.cosechaForm.value;
    const currentUser = this.authService.currentUser();
    const idCiclo = Number(val.id_ciclo);
    const calidadSeleccionada = String(val.calidad_grado || 'PRIMERA').trim().toUpperCase();
    const calidadApi = (this.esCalidadBase(calidadSeleccionada) ? calidadSeleccionada : 'PRIMERA') as
      | 'PRIMERA'
      | 'SEGUNDA'
      | 'DESCARTE';

    // DTO Oficial para backend NestJS (HU03)
    const dto: CrearCosechaDto = {
      idCiclo: idCiclo,
      fechaCosecha: val.fecha_cosecha,
      kilosNetos: Number(val.kilos_netos),
      calidadGrado: calidadApi
    };

    // Enviar a la API de backend NestJS usando produccionApi para obtener idCosecha real
    this.produccionApi.registrarCosecha(dto).subscribe({
      next: (resApi) => {
        const idCosechaReal = Number(resApi?.idCosecha ?? 0);
        if (idCosechaReal > 0 && calidadSeleccionada !== calidadApi) {
          this.guardarEtiquetaCustom(idCosechaReal, calidadSeleccionada);
        }

        // Actualizar estado reactivo local y sincronizar con backend
        this.erpService.registrarCosecha({
          id_ciclo: idCiclo,
          fecha_cosecha: val.fecha_cosecha,
          kilos_netos: Number(val.kilos_netos),
          calidad_grado: calidadSeleccionada as any,
          id_usuario_pesaje: currentUser?.id_usuario || 2
        });

        this.erpService.cargarCiclos().subscribe();
        this.cargarCosechasDesdeBackend();
        this.mensajeExito.set(`Pesaje de ${val.kilos_netos} Kg (${calidadSeleccionada}) registrado exitosamente.`);
        this.cosechaForm.patchValue({ kilos_netos: null });
      },
      error: (errApi) => {
        console.warn('⚠️ [POST Registrar Cosecha] Error:', errApi);
        const detalle = errApi?.error?.message;
        const msg = Array.isArray(detalle) ? detalle.join(' • ') : (detalle || 'No se pudo registrar el pesaje en el servidor.');
        this.mensajeError.set(msg);
      }
    });
  }
}
