import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { ErpDataService } from '../../core/services/erp-data.service';
import { AuthService } from '../../core/services/auth.service';
import { CostosApiService } from '../../core/services/costos-api.service';
import { ProduccionApiService } from '../../core/services/produccion.service';
import { LaborAgricola } from '../../core/models/erp.models';
import { TipoLabor } from '../../core/models/enum.types';
import { CrearLaborDto } from '../../core/models/dtos';

/**
 * Componente para el Registro de Labores Agrícolas en Terreno (HU02).
 * Permite registrar faenas en los invernaderos (riego, fertilización, fitosanitarios, siembra y cosecha),
 * asignar trabajador real, asociar la nave y consultar labores por nave y día desde el backend.
 */
@Component({
  selector: 'app-registro-labores',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './registro-labores.component.html'
})
export class RegistroLaboresComponent implements OnInit {
  // Servicios de datos y sesión
  readonly erpService = inject(ErpDataService);
  readonly authService = inject(AuthService);
  private readonly costosApi = inject(CostosApiService);
  private readonly produccionApi = inject(ProduccionApiService);
  private readonly fb = inject(FormBuilder);

  // Mensaje de éxito / advertencia
  readonly mensajeExito = signal<string | null>(null);
  readonly mensajeError = signal<string | null>(null);
  readonly cargandoLabores = signal<boolean>(false);
  readonly cargandoTrabajadores = signal<boolean>(false);

  // Nómina real de trabajadores/operarios activos
  readonly trabajadoresDisponibles = signal<string[]>([]);

  // Filtros de visualización de labores por Nave y Día
  readonly filtroNaveId = signal<string>('TODAS');
  readonly filtroFecha = signal<string>('');
  private ciclosCargadosKey = '';

  // Listado de tipos de labores agronómicas contempladas en el sistema
  readonly tiposLabor: TipoLabor[] = [
    'SIEMBRA',
    'RIEGO',
    'FERTILIZACION',
    'FITOSANITARIO',
    'COSECHA'
  ];

  // Formulario reactivo para la captura de faenas
  readonly laborForm: FormGroup = this.fb.group({
    id_nave: ['', [Validators.required]],
    id_ciclo: ['', [Validators.required]],
    trabajador_ejecutor: ['', [Validators.required]],
    tipo_labor: ['RIEGO', [Validators.required]],
    fecha_ejecucion: [new Date().toISOString().split('T')[0], [Validators.required]],
    horas_dedicadas: [4, [Validators.required, Validators.min(0.5)]],
    id_insumo_utilizado: [''],
    cantidad_insumo_utilizado: [null],
    observaciones_tecnicas: ['']
  });

  // Ciclos filtrados según la nave seleccionada en el formulario (o todos los activos)
  readonly ciclosActivosFiltrados = computed(() => {
    const idNaveForm = Number(this.naveFormId());
    const activos = this.erpService.ciclosActivos();
    if (!idNaveForm) return activos;
    return activos.filter((c) => c.id_nave === idNaveForm);
  });

  readonly naveFormId = signal<string>('');

  // Historial filtrado por Nave y Día
  readonly laboresFiltradas = computed(() => {
    const naveFiltro = this.filtroNaveId();
    const fechaFiltro = this.filtroFecha();
    const ciclos = this.erpService.ciclos();

    return this.erpService.labores().filter((labor) => {
      if (naveFiltro !== 'TODAS') {
        const ciclo = ciclos.find((c) => c.id_ciclo === labor.id_ciclo);
        if (!ciclo || String(ciclo.id_nave) !== naveFiltro) {
          return false;
        }
      }
      if (fechaFiltro) {
        const fechaLabor = (labor.fecha_ejecucion || '').slice(0, 10);
        if (fechaLabor !== fechaFiltro) {
          return false;
        }
      }
      return true;
    });
  });

  constructor() {
    effect(() => {
      const ciclos = this.erpService.ciclos();
      if (ciclos.length > 0) {
        const key = ciclos.map((c) => c.id_ciclo).join(',');
        if (key !== this.ciclosCargadosKey) {
          this.ciclosCargadosKey = key;
          this.cargarLaboresDesdeBackend(ciclos.map((c) => c.id_ciclo));
        }

        // Preseleccionar nave y ciclo activos si aún no hay selección
        if (!this.laborForm.get('id_ciclo')?.value) {
          const primerActivo = ciclos.find((c) => c.estado === 'ACTIVO');
          if (primerActivo) {
            this.naveFormId.set(String(primerActivo.id_nave));
            this.laborForm.patchValue({
              id_nave: String(primerActivo.id_nave),
              id_ciclo: String(primerActivo.id_ciclo)
            });
          }
        }
      }
    });
  }

  ngOnInit(): void {
    this.cargarTrabajadoresReales();
  }

  private cargarTrabajadoresReales(): void {
    this.cargandoTrabajadores.set(true);
    this.costosApi.listarTrabajadores().subscribe({
      next: (lista) => {
        const activos = (lista || [])
          .filter((t) => t.activo !== false)
          .map((t) => `${t.nombres} ${t.apellidos} (${t.cargo})`.replace(/\s+/g, ' ').trim());

        this.trabajadoresDisponibles.set(activos);

        if (activos.length > 0 && !this.laborForm.get('trabajador_ejecutor')?.value) {
          this.laborForm.patchValue({ trabajador_ejecutor: activos[0] });
        }
        this.cargandoTrabajadores.set(false);
      },
      error: (err) => {
        console.warn('⚠️ Error cargando trabajadores reales:', err);
        this.cargandoTrabajadores.set(false);
      }
    });
  }

  cargarLaboresDesdeBackend(idsCiclos?: number[]): void {
    const ids = idsCiclos && idsCiclos.length > 0
      ? idsCiclos
      : this.erpService.ciclos().map((c) => c.id_ciclo);

    if (ids.length === 0) return;

    this.cargandoLabores.set(true);
    forkJoin(
      ids.map((id) =>
        this.produccionApi.listarLaboresPorCiclo(id).pipe(catchError(() => of([])))
      )
    ).subscribe({
      next: (listasPorCiclo) => {
        const todas = listasPorCiclo
          .flat()
          .map((l) => this.normalizarLaborApi(l))
          .sort((a, b) => b.fecha_ejecucion.localeCompare(a.fecha_ejecucion) || b.id_labor - a.id_labor);

        this.erpService.labores.set(todas);
        this.cargandoLabores.set(false);
      },
      error: () => {
        this.cargandoLabores.set(false);
      }
    });
  }

  private normalizarLaborApi(l: any): LaborAgricola {
    const obs = String(l.observacionesTecnicas ?? l.observaciones_tecnicas ?? '').trim();
    const matchEjecutor = obs.match(/^\[Ejecutor:\s*([^\]]+)\]\s*(.*)$/);
    const nombreResponsable = matchEjecutor
      ? matchEjecutor[1].trim()
      : (l.usuarioResponsable?.nombreCompleto ?? l.nombre_responsable ?? 'Responsable de Campo');
    const obsLimpia = matchEjecutor ? matchEjecutor[2].trim() : obs;

    const fechaRaw = l.fechaEjecucion ?? l.fecha_ejecucion ?? '';
    const fechaIso = fechaRaw ? new Date(fechaRaw).toISOString().split('T')[0] : '';

    return {
      id_labor: Number(l.idLabor ?? l.id_labor ?? 0),
      id_ciclo: Number(l.idCiclo ?? l.id_ciclo ?? 0),
      tipo_labor: (l.tipoLabor ?? l.tipo_labor ?? 'RIEGO') as TipoLabor,
      fecha_ejecucion: fechaIso,
      horas_dedicadas: Number(l.horasDedicadas ?? l.horas_dedicadas ?? 0),
      id_usuario_responsable: Number(l.idUsuarioResponsable ?? l.id_usuario_responsable ?? 0),
      nombre_responsable: nombreResponsable,
      observaciones_tecnicas: obsLimpia || obs
    };
  }

  onNaveChange(idNaveStr: string): void {
    this.naveFormId.set(idNaveStr);
    const idNave = Number(idNaveStr);
    const cicloActivoNave = this.erpService.ciclosActivos().find((c) => c.id_nave === idNave);
    this.laborForm.patchValue({
      id_ciclo: cicloActivoNave ? String(cicloActivoNave.id_ciclo) : ''
    });
  }

  onCicloChange(idCicloStr: string): void {
    const idCiclo = Number(idCicloStr);
    const ciclo = this.erpService.ciclos().find((c) => c.id_ciclo === idCiclo);
    if (ciclo) {
      this.naveFormId.set(String(ciclo.id_nave));
      this.laborForm.patchValue({ id_nave: String(ciclo.id_nave) }, { emitEvent: false });
    }
  }

  getNombreNavePorCiclo(idCiclo: number): string {
    const ciclo = this.erpService.ciclos().find((c) => c.id_ciclo === idCiclo);
    if (!ciclo) return 'Nave desconocida';
    const nave = this.erpService.naves().find((n) => n.id_nave === ciclo.id_nave);
    return nave ? nave.nombre : `Nave #${ciclo.id_nave}`;
  }

  seleccionarHoyFiltro(): void {
    this.filtroFecha.set(new Date().toISOString().split('T')[0]);
  }

  /**
   * Actualiza el tipo de labor en el formulario al hacer clic sobre el botón correspondiente
   */
  seleccionarTipoLabor(tipo: TipoLabor): void {
    this.laborForm.patchValue({ tipo_labor: tipo });
  }

  /**
   * Retorna el emoji representativo para cada tipo de labor agronómica
   */
  getIconoLabor(tipo: TipoLabor): string {
    switch (tipo) {
      case 'SIEMBRA': return '🌱';
      case 'RIEGO': return '💧';
      case 'FERTILIZACION': return '🧪';
      case 'FITOSANITARIO': return '🛡️';
      case 'COSECHA': return '🧺';
    }
  }

  /**
   * Procesa el formulario, registra la labor en ErpDataService e imputa costos y consumos
   */
  onSubmitLabor(): void {
    if (this.laborForm.invalid) return;
    this.mensajeError.set(null);

    const val = this.laborForm.value;
    const currentUser = this.authService.currentUser();
    const idCiclo = Number(val.id_ciclo);
    const trabajador = val.trabajador_ejecutor || 'Operario de Campo';

    // Se incorpora la asignación del trabajador en observaciones para trazabilidad
    const obsFinal = `[Ejecutor: ${trabajador}] ${val.observaciones_tecnicas || ''}`.trim();

    // DTO Oficial para backend NestJS (HU02)
    const dto: CrearLaborDto = {
      idCiclo: idCiclo,
      tipoLabor: val.tipo_labor,
      fechaEjecucion: val.fecha_ejecucion,
      horasDedicadas: Number(val.horas_dedicadas || 4),
      observacionesTecnicas: obsFinal
    };

    // Enviar a la API de backend NestJS
    this.erpService.registrarLaborApi(dto).subscribe({
      next: (res) => {
        if (!res.exito) {
          this.mensajeError.set(res.mensaje || 'No se pudo registrar la labor en el servidor.');
          return;
        }

        // Actualizar estado reactivo local del ERP y recargar labores reales del backend
        this.erpService.registrarLabor({
          id_ciclo: idCiclo,
          tipo_labor: val.tipo_labor,
          fecha_ejecucion: val.fecha_ejecucion,
          horas_dedicadas: Number(val.horas_dedicadas || 4),
          id_usuario_responsable: currentUser?.id_usuario || 2,
          nombre_responsable: trabajador,
          observaciones_tecnicas: obsFinal,
          id_insumo_utilizado: val.id_insumo_utilizado ? Number(val.id_insumo_utilizado) : undefined,
          cantidad_insumo_utilizado: val.cantidad_insumo_utilizado ? Number(val.cantidad_insumo_utilizado) : undefined
        });

        this.cargarLaboresDesdeBackend();
        this.mensajeExito.set(`Labor de ${val.tipo_labor} ejecutada por ${trabajador} registrada exitosamente.`);
        this.laborForm.patchValue({
          id_insumo_utilizado: '',
          cantidad_insumo_utilizado: null,
          observaciones_tecnicas: ''
        });
      },
      error: (errApi) => {
        console.warn('⚠️ [POST Registrar Labor HU02] Error:', errApi);
        const detalle = errApi?.error?.message;
        const msg = Array.isArray(detalle) ? detalle.join(' • ') : (detalle || 'No se pudo registrar la labor en el servidor.');
        this.mensajeError.set(msg);
      }
    });
  }
}
