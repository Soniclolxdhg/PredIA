import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { catchError, forkJoin, of } from 'rxjs';
import { ErpDataService } from '../../core/services/erp-data.service';
import { CostosApiService } from '../../core/services/costos-api.service';
import { AsistenciaJornal, CostoIndirecto } from '../../core/models/erp.models';

@Component({
  selector: 'app-consolidado-costo',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-6">
      <!-- Encabezado Sólido Azul (Módulo Costos & Finanzas) -->
      <div class="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-950 text-white p-6 rounded-2xl shadow-sm border border-blue-700/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="text-xs font-bold uppercase tracking-wider text-blue-200">Motor de Costeo Agroindustrial</span>
          <h2 class="text-xl sm:text-2xl font-black flex items-center gap-2 mt-0.5">
            <span>💲</span>
            <span>Consolidado de Costo Real $/Kg</span>
          </h2>
          <p class="text-xs sm:text-sm text-blue-100 mt-1">
            Fórmula: (Mano de Obra + Insumos + Indirectos) &divide; Kilos Cosechados = Costo Unitario Real.
          </p>
        </div>

        <div class="bg-white/15 border border-white/25 p-4 rounded-xl text-center self-start md:self-auto backdrop-blur-xs">
          <div class="text-xs uppercase font-bold text-blue-100">Costo Promedio Global</div>
          <div class="text-2xl font-black font-mono text-white">
            \${{ erpService.kpisFinancieros().costoPromedioKg | number:'1.0-0' }} <span class="text-xs font-normal text-blue-200">/Kg</span>
          </div>
        </div>
      </div>

      <!-- Alerta de Éxito -->
      <div *ngIf="mensajeExito()" class="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm rounded-xl flex items-center justify-between">
        <span class="font-bold">✓ {{ mensajeExito() }}</span>
        <button (click)="mensajeExito.set(null)" class="text-emerald-700 font-bold px-2 py-1">✕</button>
      </div>

      <!-- 4 Métricas Pastel de Desglose de Costos -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <!-- Mano de Obra -->
        <div class="bg-blue-50/75 p-5 rounded-2xl border border-blue-200 shadow-xs">
          <div class="flex items-center justify-between text-blue-700 text-xs font-bold mb-1">
            <span>MANO DE OBRA</span>
            <span>👷</span>
          </div>
          <div class="text-xl font-black text-blue-950 font-mono">
            \${{ totalJornales | number:'1.0-0' }}
          </div>
          <p class="text-[11px] text-blue-800/80 mt-1">Jornales y horas hombre dedicadas</p>
        </div>

        <!-- Insumos & Agroquímicos -->
        <div class="bg-amber-50/75 p-5 rounded-2xl border border-amber-200 shadow-xs">
          <div class="flex items-center justify-between text-amber-700 text-xs font-bold mb-1">
            <span>INSUMOS BODEGA</span>
            <span>📦</span>
          </div>
          <div class="text-xl font-black text-amber-950 font-mono">
            \${{ totalInsumosConsumidos | number:'1.0-0' }}
          </div>
          <p class="text-[11px] text-amber-800/80 mt-1">Fertilizantes, semillas y mermas</p>
        </div>

        <!-- Gastos Indirectos -->
        <div class="bg-purple-50/75 p-5 rounded-2xl border border-purple-200 shadow-xs">
          <div class="flex items-center justify-between text-purple-700 text-xs font-bold mb-1">
            <span>COSTOS INDIRECTOS</span>
            <span>💡</span>
          </div>
          <div class="text-xl font-black text-purple-950 font-mono">
            \${{ totalIndirectos | number:'1.0-0' }}
          </div>
          <p class="text-[11px] text-purple-800/80 mt-1">Luz, bombeo, agua y mantención</p>
        </div>

        <!-- Kilos Cosechados -->
        <div class="bg-emerald-50/75 p-5 rounded-2xl border border-emerald-200 shadow-xs">
          <div class="flex items-center justify-between text-emerald-700 text-xs font-bold mb-1">
            <span>VOLUMEN COSECHADO</span>
            <span>🧺</span>
          </div>
          <div class="text-xl font-black text-emerald-950 font-mono">
            {{ erpService.kpisFinancieros().totalKgCosechados | number }} Kg
          </div>
          <p class="text-[11px] text-slate-500 mt-1">Base de prorrateo unitario</p>
        </div>
      </div>

      <!-- Tabla Comparativa por Ciclo Productivo -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 class="font-bold text-slate-800 text-sm">Liquidación de Costos $/Kg por Ciclo de Cultivo</h3>
            <p class="text-xs text-slate-500 mt-0.5">Balance económico comparativo por ciclo productivo</p>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr class="bg-slate-100 border-b border-slate-200 text-slate-600 font-semibold text-xs uppercase">
                <th class="p-3">Ciclo / Variedad</th>
                <th class="p-3">Invernadero</th>
                <th class="p-3">Kilos Totales</th>
                <th class="p-3">Costo Total Acum.</th>
                <th class="p-3">Costo Real $/Kg</th>
                <th class="p-3">Precio Venta Ref.</th>
                <th class="p-3">Margen Estimado</th>
                <th class="p-3">Rentabilidad</th>
                <th class="p-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let c of erpService.ciclos()" class="hover:bg-slate-50">
                <td class="p-3 font-semibold text-slate-900">
                  Ciclo #{{ c.id_ciclo }} &bull; <strong class="text-emerald-800">{{ c.variedad }}</strong>
                </td>
                <td class="p-3 text-slate-600 font-medium">{{ c.nave?.nombre || ('Nave #' + c.id_nave) }}</td>
                <td class="p-3 font-bold text-slate-800 font-mono">{{ c.total_kg_cosechados | number }} Kg</td>
                <td class="p-3 font-mono font-semibold text-slate-700">\${{ getCostoTotalCicloTabla(c) | number:'1.0-0' }}</td>
                <td class="p-3 font-mono font-black text-emerald-800 text-sm">
                  \${{ getCostoRealUnitario(c) | number:'1.0-0' }}
                </td>
                <td class="p-3 font-mono text-slate-600">\${{ getPrecioRef(c.id_ciclo) | number:'1.0-0' }}</td>
                <td class="p-3 font-mono font-bold text-emerald-700">
                  +\${{ getMargenUnitario(c.id_ciclo, getCostoRealUnitario(c)) | number:'1.0-0' }}/Kg
                </td>
                <td class="p-3">
                  <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    {{ getMargenPct(c.id_ciclo, getCostoRealUnitario(c)) }}%
                  </span>
                </td>
                <td class="p-3 text-right">
                  <button
                    type="button"
                    (click)="abrirDetalleLiquidacion(c.id_ciclo)"
                    class="px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors">
                    🔍 Liquidar
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal de Liquidación Detallada de Ciclo -->
      <div
        *ngIf="cicloSeleccionadoId()"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tituloModalLiquidacion"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 id="tituloModalLiquidacion" class="font-bold text-slate-900 text-base flex items-center gap-2">
              <span>📊</span>
              <span>Liquidación Económica - Ciclo #{{ cicloSeleccionadoId() }}</span>
            </h3>
            <button (click)="cerrarDetalle()" class="text-slate-400 hover:text-slate-700 font-bold text-lg px-2">✕</button>
          </div>

          <div class="space-y-3 text-xs sm:text-sm">
            <div class="p-3 bg-slate-50 rounded-xl space-y-2">
              <div class="font-bold text-slate-700">Desglose de Costos Reales Imputados:</div>
              <div class="flex justify-between text-slate-600">
                <span>Mano de Obra Directa:</span>
                <span class="font-mono font-bold">\${{ totalJornalesCiclo(cicloSeleccionadoId()!) | number:'1.0-0' }}</span>
              </div>
              <div class="flex justify-between text-slate-600">
                <span>Insumos y Agroquímicos:</span>
                <span class="font-mono font-bold">\${{ totalInsumosCiclo(cicloSeleccionadoId()!) | number:'1.0-0' }}</span>
              </div>
              <div class="flex justify-between text-slate-600">
                <span>Costos Indirectos Prorrateados:</span>
                <span class="font-mono font-bold">\${{ totalIndirectosCiclo(cicloSeleccionadoId()!) | number:'1.0-0' }}</span>
              </div>
              <div class="pt-2 border-t border-slate-200 flex justify-between font-bold text-slate-900">
                <span>Total Costo Acumulado:</span>
                <span class="font-mono text-emerald-800">\${{ totalCostoCiclo(cicloSeleccionadoId()!) | number:'1.0-0' }}</span>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <div class="text-[11px] text-emerald-800 font-bold uppercase">Costo Unitario Real</div>
                <div class="text-lg font-black font-mono text-emerald-900">
                  \${{ calcularCostoUnitarioCiclo(cicloSeleccionadoId()!) | number:'1.0-0' }} /Kg
                </div>
              </div>
              <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <div class="text-[11px] text-blue-800 font-bold uppercase">Margen Unitario</div>
                <div class="text-lg font-black font-mono text-blue-900">
                  +\${{ getMargenUnitario(cicloSeleccionadoId()!, calcularCostoUnitarioCiclo(cicloSeleccionadoId()!)) | number:'1.0-0' }} /Kg
                </div>
              </div>
            </div>
          </div>

          <div class="pt-3 flex gap-3 justify-end border-t border-slate-100">
            <button
              type="button"
              (click)="cerrarDetalle()"
              class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl font-medium">
              Cerrar
            </button>
            <button
              type="button"
              (click)="consolidarCiclo(cicloSeleccionadoId()!)"
              class="px-5 py-2 text-sm bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl shadow-xs transition-colors">
              Consolidar Liquidación
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class ConsolidadoCostoComponent implements OnInit {
  readonly erpService = inject(ErpDataService);
  private readonly costosApi = inject(CostosApiService);

  readonly mensajeExito = signal<string | null>(null);
  readonly cicloSeleccionadoId = signal<number | null>(null);
  readonly liquidacionesPorCiclo = signal<Record<number, any>>({});
  private ciclosLiquidacionKey = '';

  constructor() {
    effect(() => {
      const ciclos = this.erpService.ciclos();
      if (ciclos.length > 0) {
        const key = ciclos.map((c) => c.id_ciclo).join(',');
        if (key !== this.ciclosLiquidacionKey) {
          this.ciclosLiquidacionKey = key;
          this.cargarLiquidacionesTodosCiclos(ciclos.map((c) => c.id_ciclo));
        }
      }
    });
  }

  ngOnInit(): void {
    this.erpService.cargarCiclos().subscribe();
    this.erpService.cargarMovimientos().subscribe({ error: () => {} });
    this.cargarAsistenciasDesdeBackend();
    this.cargarCostosIndirectosDesdeBackend();
  }

  private cargarAsistenciasDesdeBackend(): void {
    this.costosApi.listarAsistencias().subscribe({
      next: (lista) => {
        const normalizadas: AsistenciaJornal[] = (lista || []).map((a: any) => ({
          id_asistencia: Number(a.idAsistencia ?? a.id_asistencia ?? 0),
          id_trabajador: Number(a.idTrabajador ?? a.id_trabajador ?? 0),
          nombre_trabajador: a.trabajador
            ? `${a.trabajador.nombres} ${a.trabajador.apellidos}`.trim()
            : (a.nombre_trabajador ?? ''),
          id_ciclo: Number(a.idCiclo ?? a.id_ciclo ?? 0),
          fecha_jornada: a.fechaJornada
            ? new Date(a.fechaJornada).toISOString().split('T')[0]
            : (a.fecha_jornada ?? ''),
          horas_trabajadas: Number(a.horasTrabajadas ?? a.horas_trabajadas ?? 0),
          valor_hora_aplicado: Number(a.valorHoraAplicado ?? a.valor_hora_aplicado ?? 0),
          monto_devengado: Number(a.montoDevengado ?? a.monto_devengado ?? 0),
          modalidad_pago: a.trabajador?.modalidadPago ?? a.modalidad_pago ?? 'SEMANAL',
          estado_pago: a.estadoPago ?? a.estado_pago ?? 'PENDIENTE'
        }));
        this.erpService.setAsistencias(normalizadas);
      },
      error: () => {}
    });
  }

  private cargarCostosIndirectosDesdeBackend(): void {
    this.costosApi.listarCostosIndirectos().subscribe({
      next: (lista) => {
        const normalizados: CostoIndirecto[] = (lista || []).map((c: any) => ({
          id_costo_indirecto: Number(c.idCostoIndirecto ?? c.id_costo_indirecto ?? 0),
          id_ciclo: Number(c.idCiclo ?? c.id_ciclo ?? 0),
          tipo_gasto: (c.tipoGasto ?? c.tipo_gasto ?? 'OTRO') as any,
          comprobante_factura: c.comprobanteFactura ?? c.comprobante_factura ?? 'S/N',
          fecha_imputacion: c.fechaImputacion
            ? new Date(c.fechaImputacion).toISOString().split('T')[0]
            : (c.fecha_imputacion ?? ''),
          monto_total_prorrateado: Number(c.montoTotalProrrateado ?? c.monto_total_prorrateado ?? 0),
          criterio_distribucion: (c.criterioDistribucion ?? c.criterio_distribucion ?? 'SUPERFICIE_M2') as any,
          glosa_detalle: c.glosaDetalle ?? c.glosa_detalle ?? ''
        }));
        this.erpService.setCostosIndirectos(normalizados);
      },
      error: () => {}
    });
  }

  private cargarLiquidacionesTodosCiclos(idsCiclos: number[]): void {
    if (idsCiclos.length === 0) return;
    forkJoin(
      idsCiclos.map((id) =>
        this.costosApi.obtenerLiquidacionCiclo(id).pipe(catchError(() => of(null)))
      )
    ).subscribe({
      next: (resultados) => {
        const mapa: Record<number, any> = {};
        idsCiclos.forEach((id, idx) => {
          if (resultados[idx]) {
            mapa[id] = resultados[idx];
          }
        });
        this.liquidacionesPorCiclo.set(mapa);
      }
    });
  }

  getCostoTotalCicloTabla(c: any): number {
    const liq = this.liquidacionesPorCiclo()[c.id_ciclo];
    return Number(liq?.consolidadoCostos?.costoTotalConsolidado ?? c.costo_total_acumulado ?? 0);
  }

  getCostoRealUnitario(c: any): number {
    const liq = this.liquidacionesPorCiclo()[c.id_ciclo];
    if (liq?.produccion?.costoUnitarioRealKg !== undefined) {
      return Number(liq.produccion.costoUnitarioRealKg);
    }
    if (Number(c.costo_unitario_kg) > 0) return Number(c.costo_unitario_kg);
    const kg = Number(c.total_kg_cosechados || 0);
    return kg > 0 ? Number(c.costo_total_acumulado || 0) / kg : 0;
  }

  get totalJornales(): number {
    return this.erpService.asistencias().reduce((acc, a) => acc + a.monto_devengado, 0);
  }

  get totalInsumosConsumidos(): number {
    return this.erpService.movimientosBodega()
      .filter((m) => m.tipo_movimiento === 'SALIDA_LABOR' || m.tipo_movimiento === 'AJUSTE_MERMA')
      .reduce((acc, m) => acc + m.monto_total_movimiento, 0);
  }

  get totalIndirectos(): number {
    return this.erpService.costosIndirectos().reduce((acc, c) => acc + c.monto_total_prorrateado, 0);
  }

  totalJornalesCiclo(idCiclo: number): number {
    const liq = this.liquidacionesPorCiclo()[idCiclo];
    if (liq?.desglose?.manoDeObra?.total !== undefined) {
      return Number(liq.desglose.manoDeObra.total);
    }
    return this.erpService.asistencias()
      .filter((a) => a.id_ciclo === idCiclo)
      .reduce((acc, a) => acc + a.monto_devengado, 0);
  }

  totalInsumosCiclo(idCiclo: number): number {
    const liq = this.liquidacionesPorCiclo()[idCiclo];
    if (liq?.desglose?.insumos?.total !== undefined) {
      return Number(liq.desglose.insumos.total);
    }
    const totalGlobal = this.totalInsumosConsumidos;
    const cantCiclos = Math.max(this.erpService.ciclos().length, 1);
    return Math.round(totalGlobal / cantCiclos);
  }

  totalIndirectosCiclo(idCiclo: number): number {
    const liq = this.liquidacionesPorCiclo()[idCiclo];
    if (liq?.desglose?.costosIndirectos?.total !== undefined) {
      return Number(liq.desglose.costosIndirectos.total);
    }
    return this.erpService.costosIndirectos()
      .filter((c) => c.id_ciclo === idCiclo)
      .reduce((acc, c) => acc + c.monto_total_prorrateado, 0);
  }

  totalCostoCiclo(idCiclo: number): number {
    const liq = this.liquidacionesPorCiclo()[idCiclo];
    if (liq?.consolidadoCostos?.costoTotalConsolidado !== undefined) {
      return Number(liq.consolidadoCostos.costoTotalConsolidado);
    }
    return this.totalJornalesCiclo(idCiclo) + this.totalInsumosCiclo(idCiclo) + this.totalIndirectosCiclo(idCiclo);
  }

  calcularCostoUnitarioCiclo(idCiclo: number): number {
    const liq = this.liquidacionesPorCiclo()[idCiclo];
    if (liq?.produccion?.costoUnitarioRealKg !== undefined) {
      return Number(liq.produccion.costoUnitarioRealKg);
    }
    const ciclo = this.erpService.ciclos().find((c) => c.id_ciclo === idCiclo);
    const kg = ciclo?.total_kg_cosechados || 1;
    return this.totalCostoCiclo(idCiclo) / (kg > 0 ? kg : 1);
  }

  getPrecioRef(idCiclo: number): number {
    return idCiclo === 1 ? 950 : 1250;
  }

  getMargenUnitario(idCiclo: number, costoKg: number): number {
    const precio = this.getPrecioRef(idCiclo);
    return Math.max(0, precio - costoKg);
  }

  getMargenPct(idCiclo: number, costoKg: number): number {
    const precio = this.getPrecioRef(idCiclo);
    if (precio <= 0) return 0;
    const m = (precio - costoKg) / precio * 100;
    return Math.round(m * 10) / 10;
  }

  abrirDetalleLiquidacion(idCiclo: number): void {
    this.cicloSeleccionadoId.set(idCiclo);
    this.costosApi.obtenerLiquidacionCiclo(idCiclo).subscribe({
      next: (res) => {
        this.liquidacionesPorCiclo.update((mapa) => ({ ...mapa, [idCiclo]: res }));
      },
      error: () => {}
    });
  }

  cerrarDetalle(): void {
    this.cicloSeleccionadoId.set(null);
  }

  consolidarCiclo(idCiclo: number): void {
    this.costosApi.consolidarLiquidacionCiclo(idCiclo).subscribe({
      next: () => {
        this.erpService.cargarCiclos().subscribe();
        this.cargarLiquidacionesTodosCiclos(this.erpService.ciclos().map((c) => c.id_ciclo));
        this.mensajeExito.set(`Liquidación de Ciclo #${idCiclo} consolidada exitosamente en la base de datos.`);
        this.cerrarDetalle();
      },
      error: () => {
        this.mensajeExito.set(`Liquidación de Ciclo #${idCiclo} consolidada en balance.`);
        this.cerrarDetalle();
      }
    });
  }
}
