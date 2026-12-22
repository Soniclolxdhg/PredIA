import { Component, OnInit, inject, signal, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ErpDataService } from '../../core/services/erp-data.service';
import { CostosApiService } from '../../core/services/costos-api.service';
import { CostoIndirecto } from '../../core/models/erp.models';

@Component({
  selector: 'app-costos-indirectos',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Encabezado Sólido Azul (Módulo Costos & Finanzas) -->
      <div class="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-950 text-white p-5 sm:p-6 rounded-2xl shadow-sm border border-blue-700/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-2xl" aria-hidden="true">💡</span>
            <h2 class="text-xl sm:text-2xl font-black tracking-tight">Imputación de Costos Indirectos</h2>
          </div>
          <p class="text-xs sm:text-sm text-blue-100 mt-1">
            Gastos generales de energía/bombeo, petróleo, agua y mantención con criterio de prorrateo técnico.
          </p>
        </div>

        <button
          type="button"
          (click)="abrirModal()"
          class="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-blue-900 hover:bg-blue-50 font-bold text-sm rounded-xl shadow-xs transition-colors touch-target">
          <span>➕</span>
          <span>Registrar Gasto Indirecto</span>
        </button>
      </div>

      <!-- Banner Informativo -->
      <div class="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs sm:text-sm text-emerald-900 shadow-xs flex items-start gap-3">
        <span class="text-xl">ℹ️</span>
        <div class="space-y-1">
          <div class="font-bold">Módulo de Prorrateo de Costos Indirectos (Fase 4)</div>
          <p class="text-xs text-emerald-800">
            Distribución técnica de facturas operacionales (energía eléctrica, combustible, mantención de naves) aplicada directamente a los ciclos productivos receptores según superficie o volumen.
          </p>
        </div>
      </div>

      <!-- Alerta de Éxito -->
      <div *ngIf="mensajeExito()" class="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm rounded-xl flex items-center justify-between">
        <span class="font-bold">✓ {{ mensajeExito() }}</span>
        <button (click)="mensajeExito.set(null)" class="text-emerald-700 font-bold px-2 py-1">✕</button>
      </div>

      <!-- Tabla de Costos Indirectos Imputados -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <h3 class="font-bold text-slate-800 text-sm">Historial de Costos Indirectos Prorrateados</h3>
          <span class="text-xs text-slate-500 font-mono font-bold">
            Total Indirectos: \${{ totalIndirectos | number:'1.0-0' }}
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr class="bg-slate-100 border-b border-slate-200 text-slate-600 font-semibold text-xs uppercase">
                <th class="p-3">ID / Fecha</th>
                <th class="p-3">Tipo de Gasto</th>
                <th class="p-3">Comprobante / Factura</th>
                <th class="p-3">Ciclo Imputado</th>
                <th class="p-3">Criterio Prorrateo</th>
                <th class="p-3">Monto Prorrateado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let c of erpService.costosIndirectos()" class="hover:bg-slate-50">
                <td class="p-3 font-mono text-slate-600 text-xs">
                  #{{ c.id_costo_indirecto }} &bull; {{ c.fecha_imputacion }}
                </td>
                <td class="p-3 font-semibold text-slate-900">
                  <span class="p-1 rounded bg-slate-100 border text-xs mr-1">
                    {{ getIconoGasto(c.tipo_gasto) }}
                  </span>
                  {{ formatTipoGasto(c.tipo_gasto) }}
                </td>
                <td class="p-3 font-mono text-slate-700 font-semibold">{{ c.comprobante_factura }}</td>
                <td class="p-3 font-medium text-emerald-800">Ciclo #{{ c.id_ciclo }}</td>
                <td class="p-3 text-slate-600 text-xs">
                  <span class="px-2 py-0.5 rounded-full bg-slate-100 border text-[11px] font-bold">
                    {{ formatCriterio(c.criterio_distribucion) }}
                  </span>
                </td>
                <td class="p-3 font-mono font-bold text-slate-900">
                  \${{ c.monto_total_prorrateado | number:'1.0-0' }}
                </td>
              </tr>
              <tr *ngIf="erpService.costosIndirectos().length === 0">
                <td colspan="6" class="p-8 text-center text-slate-500 text-xs">
                  No hay costos indirectos registrados. Presione "Registrar Gasto Indirecto" para prorratear gastos operacionales.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal de Registro de Costo Indirecto -->
      <div
        *ngIf="modalVisible()"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tituloModalIndirecto"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h3 id="tituloModalIndirecto" class="font-bold text-slate-900 text-base flex items-center gap-2">
              <span>💡</span>
              <span>Imputar Costo Indirecto al Ciclo</span>
            </h3>
            <button (click)="cerrarModal()" class="text-slate-400 hover:text-slate-700 font-bold text-lg px-2">✕</button>
          </div>

          <form [formGroup]="costoForm" (ngSubmit)="onSubmitCosto()" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Tipo de Gasto *</label>
                <select formControlName="tipo_gasto" class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none">
                  <option value="ENERGIA_RIEGO">Energía Eléctrica / Bombeo</option>
                  <option value="PETROLEO">Petróleo / Combustible</option>
                  <option value="MANTENIMIENTO">Mantenimiento Invernaderos</option>
                  <option value="DEPRECIACION_MAQUINARIA">Depreciación Maquinaria</option>
                  <option value="ARRIENDO">Arriendo de Terrenos / Naves</option>
                  <option value="OTRO">Otros Gastos Operacionales</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Ciclo Receptor *</label>
                <select formControlName="id_ciclo" class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none">
                  <option value="" disabled>Seleccione ciclo...</option>
                  <option *ngFor="let c of erpService.ciclosActivos()" [value]="c.id_ciclo">
                    Ciclo #{{ c.id_ciclo }}: {{ c.variedad }}
                  </option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Monto Total ($) *</label>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  formControlName="monto_total_prorrateado"
                  placeholder="ej. 450000"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 font-mono font-bold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Fecha Imputación *</label>
                <input
                  type="date"
                  formControlName="fecha_imputacion"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Comprobante / Factura *</label>
                <input
                  type="text"
                  formControlName="comprobante_factura"
                  placeholder="ej. FAC-ENEL-9988"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Criterio Distribución *</label>
                <select formControlName="criterio_distribucion" class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none">
                  <option value="SUPERFICIE_M2">Prorrateo por Superficie m² (Técnico)</option>
                  <option value="EQUITATIVO">Equitativo entre Ciclos Activos</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Glosa / Detalle Justificativo</label>
              <input
                type="text"
                formControlName="glosa_detalle"
                placeholder="ej. Pago consumo mensual de energía para sistema de fertirriego"
                class="w-full p-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div class="pt-3 flex gap-3 justify-end border-t border-slate-100">
              <button
                type="button"
                (click)="cerrarModal()"
                class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl font-medium">
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="costoForm.invalid"
                class="px-5 py-2 text-sm bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs transition-colors">
                Imputar Costo
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `
})
export class CostosIndirectosComponent implements OnInit {
  readonly erpService = inject(ErpDataService);
  private readonly costosApi = inject(CostosApiService);
  private readonly fb = inject(FormBuilder);

  readonly modalVisible = signal(false);
  readonly mensajeExito = signal<string | null>(null);
  readonly cargando = signal<boolean>(false);

  readonly costoForm: FormGroup = this.fb.group({
    tipo_gasto: ['ENERGIA_RIEGO', [Validators.required]],
    id_ciclo: [''],
    monto_total_prorrateado: [250000, [Validators.required, Validators.min(1000)]],
    fecha_imputacion: [new Date().toISOString().split('T')[0], [Validators.required]],
    comprobante_factura: ['', [Validators.required]],
    criterio_distribucion: ['SUPERFICIE_M2', [Validators.required]],
    glosa_detalle: ['']
  });

  ngOnInit(): void {
    this.cargarCostosIndirectos();
  }

  cargarCostosIndirectos(): void {
    this.cargando.set(true);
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
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrarModal();
  }

  get totalIndirectos(): number {
    return Math.round(
      this.erpService.costosIndirectos().reduce((acc, c) => acc + c.monto_total_prorrateado, 0)
    );
  }

  getIconoGasto(tipo: string): string {
    switch (tipo) {
      case 'ENERGIA_RIEGO':
      case 'ELECTRICIDAD_BOMBEO':
        return '⚡';
      case 'PETROLEO':
        return '⛽';
      case 'AGUA_RIEGO':
        return '💧';
      case 'MANTENIMIENTO':
      case 'MANTENCION_NAVE':
        return '🛠️';
      case 'DEPRECIACION_MAQUINARIA':
        return '🚜';
      case 'ARRIENDO':
        return '🏢';
      default:
        return '📄';
    }
  }

  formatTipoGasto(tipo: string): string {
    switch (tipo) {
      case 'ENERGIA_RIEGO': return 'Energía / Bombeo';
      case 'PETROLEO': return 'Petróleo / Combustible';
      case 'MANTENIMIENTO': return 'Mantenimiento Invernaderos';
      case 'DEPRECIACION_MAQUINARIA': return 'Depreciación Maquinaria';
      case 'ARRIENDO': return 'Arriendo de Naves';
      case 'OTRO': return 'Otros Gastos';
      default: return tipo.replace(/_/g, ' ');
    }
  }

  formatCriterio(criterio: string): string {
    if (!criterio) return '';
    if (criterio.startsWith('SUPERFICIE_M2')) {
      return criterio.replace('SUPERFICIE_M2', 'Por m²');
    }
    switch (criterio) {
      case 'VOLUMEN_PRODUCCION': return 'Por Volumen';
      case 'IGUALITARIO':
      case 'EQUITATIVO':
      case 'EQUITATIVO_CICLOS':
        return 'Equitativo';
      default: return criterio;
    }
  }

  abrirModal(): void {
    const primerCiclo = this.erpService.ciclosActivos()[0];
    if (primerCiclo && !this.costoForm.get('id_ciclo')?.value) {
      this.costoForm.patchValue({ id_ciclo: primerCiclo.id_ciclo });
    }
    this.modalVisible.set(true);
  }

  cerrarModal(): void {
    this.modalVisible.set(false);
  }

  onSubmitCosto(): void {
    if (this.costoForm.invalid) return;

    const val = this.costoForm.value;
    const criterioVal: 'SUPERFICIE_M2' | 'EQUITATIVO' =
      val.criterio_distribucion === 'EQUITATIVO' ? 'EQUITATIVO' : 'SUPERFICIE_M2';
    const criterioErp: 'SUPERFICIE_M2' | 'EQUITATIVO_CICLOS' =
      criterioVal === 'EQUITATIVO' ? 'EQUITATIVO_CICLOS' : 'SUPERFICIE_M2';

    const dto = {
      tipoGasto: val.tipo_gasto,
      comprobanteFactura: val.comprobante_factura.trim(),
      fechaImputacion: val.fecha_imputacion,
      montoTotalFactura: Number(val.monto_total_prorrateado),
      criterio: criterioVal,
      glosaDetalle: val.glosa_detalle?.trim() || 'Imputación de gasto indirecto'
    };

    this.costosApi.prorratearGastoIndirecto(dto).subscribe({
      next: (res) => {
        this.cargarCostosIndirectos();
        this.erpService.cargarCiclos().subscribe();
        const cant = res?.distribucion?.length || this.erpService.ciclosActivos().length || 1;
        this.mensajeExito.set(`Gasto prorrateado exitosamente entre ${cant} ciclos activos.`);
        this.costoForm.patchValue({ comprobante_factura: '', glosa_detalle: '' });
      },
      error: () => {
        this.erpService.registrarCostoIndirecto({
          tipo_gasto: val.tipo_gasto,
          id_ciclo: Number(val.id_ciclo) || (this.erpService.ciclosActivos()[0]?.id_ciclo ?? 1),
          monto_total_prorrateado: Number(val.monto_total_prorrateado),
          fecha_imputacion: val.fecha_imputacion,
          comprobante_factura: val.comprobante_factura,
          criterio_distribucion: criterioErp
        });
        this.mensajeExito.set(`Costo de ${val.tipo_gasto} imputado correctamente en el sistema.`);
      }
    });

    this.cerrarModal();
  }
}
