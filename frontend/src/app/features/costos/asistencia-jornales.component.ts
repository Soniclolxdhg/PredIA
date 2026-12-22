import { Component, inject, signal, computed, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ErpDataService } from '../../core/services/erp-data.service';
import { CostosApiService } from '../../core/services/costos-api.service';
import { AsistenciaJornal } from '../../core/models/erp.models';
import { TrabajadorDto, CrearAsistenciaDto, CrearTrabajadorDto } from '../../core/models/dtos';
import { rutChilenoValidator, formatearRutChileno } from '../../core/validators/rut.validator';

@Component({
  selector: 'app-asistencia-jornales',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <!-- Encabezado Sólido Azul (Módulo Costos & Finanzas) -->
      <div class="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-950 text-white p-5 sm:p-6 rounded-2xl shadow-sm border border-blue-700/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-2xl" aria-hidden="true">👷</span>
            <h2 class="text-xl sm:text-2xl font-black tracking-tight">Asistencia & Jornales de Mano de Obra</h2>
          </div>
          <p class="text-xs sm:text-sm text-blue-100 mt-1">
            Imputación de horas hombre, gestión de trabajadores agrícolas y control de pago de jornales.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="abrirModalTrabajador()"
            class="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs sm:text-sm rounded-xl transition-colors">
            <span>👤</span>
            <span>+ Nuevo Trabajador</span>
          </button>

          <button
            type="button"
            (click)="abrirModal()"
            class="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-blue-900 hover:bg-blue-50 font-bold text-sm rounded-xl shadow-xs transition-colors touch-target">
            <span>➕</span>
            <span>Registrar Jornada</span>
          </button>
        </div>
      </div>

      <!-- Tarjetas KPI Pastel -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div class="bg-blue-50/80 p-4 rounded-2xl border border-blue-200 shadow-xs">
          <div class="text-xs font-bold text-blue-700 uppercase tracking-wider">Trabajadores Disponibles</div>
          <div class="text-2xl font-black text-blue-950 mt-1">{{ trabajadoresDisponibles().length }}</div>
        </div>
        <div class="bg-emerald-50/80 p-4 rounded-2xl border border-emerald-200 shadow-xs">
          <div class="text-xs font-bold text-emerald-700 uppercase tracking-wider flex items-center justify-between gap-1">
            <span>Total Devengado</span>
            <span class="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
              {{ verTodosMeses() ? 'Histórico' : mesSeleccionado() }}
            </span>
          </div>
          <div class="text-2xl font-black font-mono text-emerald-900 mt-1">\${{ totalDevengado | number:'1.0-0' }}</div>
        </div>
        <div class="bg-amber-50/80 p-4 rounded-2xl border border-amber-200 shadow-xs">
          <div class="text-xs font-bold text-amber-700 uppercase tracking-wider">Jornales Pendientes</div>
          <div class="text-2xl font-black text-amber-900 mt-1">{{ totalPendientes() }}</div>
        </div>
        <div class="bg-purple-50/80 p-4 rounded-2xl border border-purple-200 shadow-xs">
          <div class="text-xs font-bold text-purple-700 uppercase tracking-wider">Jornales Pagados</div>
          <div class="text-2xl font-black text-purple-900 mt-1">{{ totalPagados() }}</div>
        </div>
      </div>

      <!-- Sección Destacada y Siempre Visible: Trabajadores Disponibles -->
      <div class="bg-white rounded-2xl border border-blue-200 shadow-xs p-4 sm:p-5 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-lg">👥</span>
            <h3 class="font-bold text-slate-800 text-sm">
              Trabajadores Agrícolas Disponibles ({{ trabajadoresDisponibles().length }})
            </h3>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="pestanaActiva.set('TRABAJADORES')"
              class="text-xs font-bold text-blue-700 hover:text-blue-900 underline">
              Ver plantilla completa
            </button>
          </div>
        </div>

        <div *ngIf="trabajadoresDisponibles().length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div
            *ngFor="let t of trabajadoresDisponibles()"
            class="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/80 hover:border-blue-400 transition-all flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-bold text-sm text-slate-900 truncate">{{ t.nombres }} {{ t.apellidos }}</div>
              <div class="text-[11px] text-slate-600 font-mono">{{ t.rut }} &bull; {{ formatCargo(t.cargo) }}</div>
              <div class="text-xs font-bold text-blue-800 font-mono mt-0.5">
                \${{ t.tarifaBase | number:'1.0-0' }}/h &bull; <span class="text-slate-600 font-sans">{{ t.modalidadPago }}</span>
              </div>
            </div>
            <div class="flex flex-col gap-1 shrink-0">
              <button
                type="button"
                (click)="abrirModalParaTrabajador(t)"
                class="px-2.5 py-1 text-[11px] font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg transition-colors">
                ➕ Imputar
              </button>
              <button
                type="button"
                (click)="abrirModalTrabajador(t)"
                class="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg transition-colors">
                ✏️ Editar
              </button>
            </div>
          </div>
        </div>

        <div *ngIf="trabajadoresDisponibles().length === 0" class="p-4 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
          <span>⚠️ No hay trabajadores disponibles registrados aún. Registra un colaborador para comenzar a imputar jornales.</span>
          <button
            type="button"
            (click)="abrirModalTrabajador()"
            class="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shrink-0">
            + Nuevo Trabajador
          </button>
        </div>
      </div>

      <!-- Alerta de Éxito o Error -->
      <div *ngIf="mensajeExito()" class="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm rounded-xl flex items-center justify-between">
        <span class="font-bold">✓ {{ mensajeExito() }}</span>
        <button (click)="mensajeExito.set(null)" class="text-emerald-700 font-bold px-2 py-1">✕</button>
      </div>

      <div *ngIf="mensajeError()" class="p-4 bg-rose-50 border border-rose-300 text-rose-800 text-sm rounded-xl flex items-center justify-between">
        <span class="font-bold">⚠️ {{ mensajeError() }}</span>
        <button (click)="mensajeError.set(null)" class="text-rose-700 font-bold px-2 py-1">✕</button>
      </div>

      <!-- Selector de Pestañas -->
      <div class="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          (click)="pestanaActiva.set('JORNADAS')"
          [class]="pestanaActiva() === 'JORNADAS' ? 'bg-blue-700 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          class="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2">
          <span>📋</span>
          <span>Jornadas & Asistencias ({{ erpService.asistencias().length }})</span>
        </button>

        <button
          type="button"
          (click)="pestanaActiva.set('TRABAJADORES')"
          [class]="pestanaActiva() === 'TRABAJADORES' ? 'bg-blue-700 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          class="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2">
          <span>👥</span>
          <span>Plantilla Completa de Trabajadores ({{ trabajadores().length }})</span>
        </button>
      </div>

      <!-- Tabla de Asistencia y Jornales (Pestaña Jornadas) -->
      <div *ngIf="pestanaActiva() === 'JORNADAS'" class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 class="font-bold text-slate-800 text-sm">Registro de Asistencia Imputada a Ciclos</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">
              {{ verTodosMeses() ? 'Mostrando historial completo' : 'Periodo seleccionado: ' + mesSeleccionado() }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5">
              <span class="text-[11px] font-bold text-slate-500 uppercase">Mes:</span>
              <input
                type="month"
                [ngModel]="mesSeleccionado()"
                (ngModelChange)="seleccionarMes($event)"
                class="text-xs font-bold text-slate-800 bg-transparent focus:outline-none" />
            </div>
            <button
              type="button"
              (click)="verTodosMeses.set(!verTodosMeses())"
              [class]="verTodosMeses() ? 'bg-blue-700 text-white border-blue-800' : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'"
              class="px-2.5 py-1.5 text-xs font-bold rounded-xl border transition-colors">
              {{ verTodosMeses() ? 'Filtrar por mes' : 'Ver todos' }}
            </button>
            <span class="text-xs text-slate-700 font-mono font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl">
              Total Devengado: \${{ totalDevengado | number:'1.0-0' }}
            </span>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr class="bg-slate-100 border-b border-slate-200 text-slate-600 font-semibold text-xs uppercase">
                <th class="p-3">Fecha</th>
                <th class="p-3">Trabajador Agrícola</th>
                <th class="p-3">Ciclo Imputado</th>
                <th class="p-3">Horas</th>
                <th class="p-3">Tarifa / Hora</th>
                <th class="p-3">Monto Devengado</th>
                <th class="p-3">Modalidad</th>
                <th class="p-3">Estado Pago</th>
                <th class="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let a of asistenciasFiltradas()" class="hover:bg-slate-50">
                <td class="p-3 text-slate-600 font-mono">{{ a.fecha_jornada }}</td>
                <td class="p-3 font-semibold text-slate-900">{{ a.nombre_trabajador || 'Trabajador #' + a.id_trabajador }}</td>
                <td class="p-3 text-blue-800 font-medium">Ciclo #{{ a.id_ciclo }}</td>
                <td class="p-3 font-bold text-slate-800">{{ a.horas_trabajadas }}h</td>
                <td class="p-3 font-mono text-slate-600">\${{ a.valor_hora_aplicado | number:'1.0-0' }}</td>
                <td class="p-3 font-mono font-bold text-slate-900">\${{ a.monto_devengado | number:'1.0-0' }}</td>
                <td class="p-3 text-slate-600 text-xs">{{ a.modalidad_pago }}</td>
                <td class="p-3">
                  <span
                    [class]="a.estado_pago === 'PAGADO' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-amber-100 text-amber-800 border-amber-300'"
                    class="px-2 py-0.5 rounded-full text-[11px] font-bold border">
                    {{ a.estado_pago }}
                  </span>
                </td>
                <td class="p-3 text-right">
                  <div class="flex items-center justify-end gap-1.5 flex-wrap">
                    <!-- Botón Editar Jornal -->
                    <button
                      type="button"
                      (click)="abrirModalEditarJornal(a)"
                      class="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors">
                      ✏️ Editar
                    </button>

                    <!-- Botón Marcar Pagado -->
                    <button
                      *ngIf="a.estado_pago === 'PENDIENTE'"
                      type="button"
                      (click)="cambiarEstadoPago(a, 'PAGADO')"
                      class="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-colors">
                      💳 Marcar Pagado
                    </button>

                    <!-- Botón Despagar con Confirmación -->
                    <button
                      *ngIf="a.estado_pago === 'PAGADO'"
                      type="button"
                      (click)="solicitarDespagar(a)"
                      class="px-2.5 py-1 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-300 transition-colors">
                      ↩️ Despagar
                    </button>
                  </div>
                </td>
              </tr>
              <tr *ngIf="asistenciasFiltradas().length === 0">
                <td colspan="9" class="p-8 text-center text-slate-500 text-xs">
                  {{ verTodosMeses()
                    ? 'No hay jornadas registradas. Presione "Registrar Jornada" para imputar horas a un ciclo activo.'
                    : 'No hay jornadas registradas para el mes ' + mesSeleccionado() + '.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Tabla de Trabajadores Agrícolas (Pestaña Trabajadores) -->
      <div *ngIf="pestanaActiva() === 'TRABAJADORES'" class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <h3 class="font-bold text-slate-800 text-sm">Directorio de Trabajadores Agrícolas Registrados</h3>
          <button
            type="button"
            (click)="abrirModalTrabajador()"
            class="text-xs font-bold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl border border-blue-200 transition-colors">
            + Registrar Trabajador
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr class="bg-slate-100 border-b border-slate-200 text-slate-600 font-semibold text-xs uppercase">
                <th class="p-3">RUN</th>
                <th class="p-3">Nombre Completo</th>
                <th class="p-3">Cargo Operacional</th>
                <th class="p-3">Modalidad Contrato</th>
                <th class="p-3">Tarifa Base ($/h)</th>
                <th class="p-3">Estado</th>
                <th class="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr *ngFor="let t of trabajadores()" class="hover:bg-slate-50">
                <td class="p-3 font-mono text-slate-700 font-semibold">{{ t.rut }}</td>
                <td class="p-3 font-semibold text-slate-900">{{ t.nombres }} {{ t.apellidos }}</td>
                <td class="p-3 text-slate-700 font-medium">{{ formatCargo(t.cargo) }}</td>
                <td class="p-3 text-slate-600">
                  <span class="px-2 py-0.5 rounded-full bg-slate-100 border text-[11px] font-bold">
                    {{ t.modalidadPago }}
                  </span>
                </td>
                <td class="p-3 font-mono font-bold text-blue-800">\${{ t.tarifaBase | number:'1.0-0' }}</td>
                <td class="p-3">
                  <span
                    [class]="t.activo ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-300'"
                    class="px-2 py-0.5 rounded-full text-[11px] font-bold border">
                    {{ t.activo ? 'ACTIVO' : 'INACTIVO' }}
                  </span>
                </td>
                <td class="p-3 text-right">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      (click)="abrirModalTrabajador(t)"
                      class="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors">
                      ✏️ Editar
                    </button>
                    <button
                      type="button"
                      (click)="abrirModalParaTrabajador(t)"
                      class="px-3 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors">
                      ➕ Imputar Jornada
                    </button>
                  </div>
                </td>
              </tr>
              <tr *ngIf="trabajadores().length === 0">
                <td colspan="7" class="p-8 text-center text-slate-500 text-xs">
                  No hay trabajadores registrados en la base de datos. Presione "+ Nuevo Trabajador" para agregar colaboradores agrícolas.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal de Registro / Edición de Asistencia (Jornal) -->
      <div
        *ngIf="modalVisible()"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tituloModalAsistencia"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h3 id="tituloModalAsistencia" class="font-bold text-slate-900 text-base flex items-center gap-2">
              <span>👷</span>
              <span>{{ asistenciaEditando() ? 'Editar Jornal de Mano de Obra' : 'Registrar Jornal de Mano de Obra' }}</span>
            </h3>
            <button (click)="cerrarModal()" class="text-slate-400 hover:text-slate-700 font-bold text-lg px-2">✕</button>
          </div>

          <form [formGroup]="asistenciaForm" (ngSubmit)="onSubmitAsistencia()" class="space-y-4">
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-xs font-bold text-slate-700">Trabajador Agrícola Registrado *</label>
                <button
                  type="button"
                  (click)="abrirModalTrabajador()"
                  class="text-[11px] text-blue-700 hover:text-blue-800 font-bold underline">
                  + Registrar nuevo
                </button>
              </div>

              <select
                formControlName="id_trabajador"
                (change)="onTrabajadorSeleccionado()"
                class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none">
                <option value="" disabled>Seleccione trabajador...</option>
                <option *ngFor="let t of trabajadores()" [value]="t.idTrabajador">
                  {{ t.nombres }} {{ t.apellidos }} ({{ t.rut }}) - {{ formatCargo(t.cargo) }}
                </option>
              </select>
              <p *ngIf="trabajadores().length === 0" class="text-xs text-amber-600 mt-1">
                ⚠️ No hay trabajadores registrados. Haz clic en "+ Registrar nuevo" para agregar uno.
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Ciclo Receptor *</label>
                <select formControlName="id_ciclo" class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none">
                  <option value="" disabled>Seleccione ciclo...</option>
                  <option *ngFor="let c of erpService.ciclosActivos()" [value]="c.id_ciclo">
                    Ciclo #{{ c.id_ciclo }}: {{ c.variedad }}
                  </option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Fecha Jornada *</label>
                <input
                  type="date"
                  formControlName="fecha_jornada"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Horas Trab. *</label>
                <input
                  type="number"
                  min="1"
                  max="16"
                  formControlName="horas_trabajadas"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 font-mono font-bold focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Valor Hora ($) *</label>
                <input
                  type="number"
                  min="1000"
                  step="100"
                  formControlName="valor_hora_aplicado"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Modalidad</label>
                <input
                  type="text"
                  formControlName="modalidad_pago"
                  readonly
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 text-slate-600 font-semibold focus:outline-none"
                />
              </div>
            </div>

            <!-- Previsualización de Monto Devengado -->
            <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs flex justify-between items-center">
              <span class="text-blue-800 font-semibold">Cálculo Automático Devengado:</span>
              <span class="font-bold text-blue-950 font-mono text-sm">
                \${{ calcularDevengadoPrevio() | number:'1.0-0' }}
              </span>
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
                [disabled]="asistenciaForm.invalid"
                class="px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs transition-colors">
                {{ asistenciaEditando() ? 'Guardar Cambios' : 'Imputar Jornada' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal de Registro / Edición de Trabajador (con validación RUN) -->
      <div
        *ngIf="modalTrabajadorVisible()"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tituloModalTrabajador"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h3 id="tituloModalTrabajador" class="font-bold text-slate-900 text-base flex items-center gap-2">
              <span>👤</span>
              <span>{{ trabajadorEditando() ? 'Editar Trabajador Agrícola' : 'Registrar Trabajador Agrícola' }}</span>
            </h3>
            <button (click)="cerrarModalTrabajador()" class="text-slate-400 hover:text-slate-700 font-bold text-lg px-2">✕</button>
          </div>

          <form [formGroup]="trabajadorForm" (ngSubmit)="onSubmitTrabajador()" class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Nombres *</label>
                <input
                  type="text"
                  formControlName="nombres"
                  placeholder="ej. Carlos"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Apellidos *</label>
                <input
                  type="text"
                  formControlName="apellidos"
                  placeholder="ej. Muñoz Silva"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-xs font-bold text-slate-700">RUN *</label>
                  <span class="text-[10px] text-slate-400 font-mono">Módulo 11</span>
                </div>
                <input
                  type="text"
                  formControlName="rut"
                  (blur)="onRutTrabajadorBlur()"
                  placeholder="12.345.678-9"
                  [class.border-rose-400]="trabajadorForm.get('rut')?.touched && trabajadorForm.get('rut')?.invalid"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
                <div *ngIf="trabajadorForm.get('rut')?.touched && trabajadorForm.get('rut')?.invalid" class="text-[11px] text-rose-600 mt-1">
                  <span *ngIf="trabajadorForm.get('rut')?.errors?.['required']">El RUN es obligatorio.</span>
                  <span *ngIf="trabajadorForm.get('rut')?.errors?.['rutInvalido']">RUN inválido (dígito verificador incorrecto).</span>
                </div>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Cargo *</label>
                <select formControlName="cargo" class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none">
                  <option value="OPERARIO_CAMPO">Operario de Campo</option>
                  <option value="COSECHADOR">Cosechador</option>
                  <option value="CHOFER">Chofer</option>
                  <option value="MECANICO">Mecánico</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Modalidad Pago *</label>
                <select formControlName="modalidadPago" class="w-full p-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none">
                  <option value="DIARIO">Diario</option>
                  <option value="SEMANAL">Semanal</option>
                  <option value="QUINCENAL">Quincenal</option>
                  <option value="MENSUAL">Mensual</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Tarifa Base / Hora ($) *</label>
                <input
                  type="number"
                  min="1000"
                  step="100"
                  formControlName="tarifaBase"
                  class="w-full p-2.5 text-sm rounded-xl border border-slate-300 font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="pt-3 flex gap-3 justify-end border-t border-slate-100">
              <button
                type="button"
                (click)="cerrarModalTrabajador()"
                class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl font-medium">
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="trabajadorForm.invalid"
                class="px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs transition-colors">
                {{ trabajadorEditando() ? 'Guardar Cambios' : 'Guardar Trabajador' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Popup de Confirmación para Despagar Jornal -->
      <div
        *ngIf="asistenciaPorDespagar() as a"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tituloModalDespagar"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-amber-200 space-y-4">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-xl shrink-0">
              ⚠️
            </div>
            <div>
              <h3 id="tituloModalDespagar" class="font-bold text-slate-900 text-base">
                Confirmar Reversión de Pago
              </h3>
              <p class="text-xs sm:text-sm text-slate-600 mt-1">
                ¿Estás seguro de que deseas <strong>despagar</strong> la jornada de
                <strong>{{ a.nombre_trabajador }}</strong> ({{ a.fecha_jornada }}) por un monto de
                <strong class="font-mono">\${{ a.monto_devengado | number:'1.0-0' }}</strong>?
              </p>
              <p class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 mt-2">
                El estado de esta jornada volverá a <strong>PENDIENTE</strong> en la base de datos.
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              (click)="cancelarDespagar()"
              class="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl">
              Cancelar
            </button>
            <button
              type="button"
              (click)="confirmarDespagar()"
              class="px-4 py-2 text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-xs transition-colors">
              Sí, revertir a Pendiente
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class AsistenciaJornalesComponent implements OnInit {
  readonly erpService = inject(ErpDataService);
  private readonly costosApi = inject(CostosApiService);
  private readonly fb = inject(FormBuilder);

  readonly pestanaActiva = signal<'JORNADAS' | 'TRABAJADORES'>('JORNADAS');
  readonly modalVisible = signal(false);
  readonly modalTrabajadorVisible = signal(false);
  readonly trabajadorEditando = signal<TrabajadorDto | null>(null);
  readonly asistenciaEditando = signal<AsistenciaJornal | null>(null);
  readonly asistenciaPorDespagar = signal<AsistenciaJornal | null>(null);

  readonly mensajeExito = signal<string | null>(null);
  readonly mensajeError = signal<string | null>(null);
  readonly trabajadores = signal<TrabajadorDto[]>([]);
  readonly mesSeleccionado = signal<string>(new Date().toISOString().slice(0, 7));
  readonly verTodosMeses = signal<boolean>(false);

  readonly trabajadoresDisponibles = computed(() =>
    this.trabajadores().filter((t) => t.activo)
  );

  readonly asistenciasFiltradas = computed(() => {
    const lista = this.erpService.asistencias();
    if (this.verTodosMeses()) return lista;
    const mes = this.mesSeleccionado();
    if (!mes) return lista;
    return lista.filter((a) => (a.fecha_jornada || '').slice(0, 7) === mes);
  });

  readonly totalPendientes = computed(() =>
    this.asistenciasFiltradas().filter((a) => a.estado_pago === 'PENDIENTE').length
  );

  readonly totalPagados = computed(() =>
    this.asistenciasFiltradas().filter((a) => a.estado_pago === 'PAGADO').length
  );

  readonly asistenciaForm: FormGroup = this.fb.group({
    id_trabajador: ['', [Validators.required]],
    id_ciclo: ['', [Validators.required]],
    fecha_jornada: [new Date().toISOString().split('T')[0], [Validators.required]],
    horas_trabajadas: [8, [Validators.required, Validators.min(1), Validators.max(16)]],
    valor_hora_aplicado: [4500, [Validators.required, Validators.min(1000)]],
    modalidad_pago: ['SEMANAL']
  });

  readonly trabajadorForm: FormGroup = this.fb.group({
    rut: ['', [Validators.required, rutChilenoValidator]],
    nombres: ['', [Validators.required, Validators.minLength(2)]],
    apellidos: ['', [Validators.required, Validators.minLength(2)]],
    cargo: ['OPERARIO_CAMPO', [Validators.required]],
    modalidadPago: ['SEMANAL', [Validators.required]],
    tarifaBase: [4500, [Validators.required, Validators.min(1000)]]
  });

  ngOnInit(): void {
    this.cargarTrabajadores();
    this.cargarAsistencias();
  }

  sanitizar(texto: string | null | undefined): string {
    if (!texto) return '';
    return texto.replace(/\uFFFD/g, 'é').replace(/Prez/g, 'Pérez').replace(/Perez/g, 'Pérez');
  }

  formatCargo(cargo: string): string {
    switch (cargo) {
      case 'OPERARIO_CAMPO': return 'Operario de Campo';
      case 'COSECHADOR': return 'Cosechador';
      case 'CHOFER': return 'Chofer';
      case 'MECANICO': return 'Mecánico';
      default: return cargo;
    }
  }

  onRutTrabajadorBlur(): void {
    const ctrl = this.trabajadorForm.get('rut');
    if (ctrl && ctrl.value) {
      ctrl.setValue(formatearRutChileno(ctrl.value), { emitEvent: true });
    }
  }

  abrirModalParaTrabajador(t: TrabajadorDto): void {
    this.asistenciaEditando.set(null);
    this.asistenciaForm.patchValue({
      id_trabajador: t.idTrabajador,
      valor_hora_aplicado: Number(t.tarifaBase) || 4500,
      modalidad_pago: t.modalidadPago || 'SEMANAL'
    });
    this.modalVisible.set(true);
  }

  abrirModalEditarJornal(a: AsistenciaJornal): void {
    this.asistenciaEditando.set(a);
    this.asistenciaForm.reset({
      id_trabajador: a.id_trabajador,
      id_ciclo: a.id_ciclo,
      fecha_jornada: a.fecha_jornada,
      horas_trabajadas: a.horas_trabajadas,
      valor_hora_aplicado: a.valor_hora_aplicado,
      modalidad_pago: a.modalidad_pago || 'SEMANAL'
    });
    this.mensajeError.set(null);
    this.modalVisible.set(true);
  }

  cargarTrabajadores(): void {
    this.costosApi.listarTrabajadores().subscribe({
      next: (lista) => {
        if (lista && Array.isArray(lista)) {
          const limpias = lista.map((t) => ({
            ...t,
            nombres: this.sanitizar(t.nombres),
            apellidos: this.sanitizar(t.apellidos)
          }));
          this.trabajadores.set(limpias);
          if (limpias.length > 0 && !this.asistenciaForm.get('id_trabajador')?.value) {
            this.asistenciaForm.patchValue({
              id_trabajador: limpias[0].idTrabajador,
              valor_hora_aplicado: Number(limpias[0].tarifaBase) || 4500,
              modalidad_pago: limpias[0].modalidadPago || 'SEMANAL'
            });
          }
        }
      },
      error: (err) => {
        console.warn('⚠️ No se pudo obtener la lista de trabajadores desde el backend:', err);
      }
    });
  }

  cargarAsistencias(): void {
    this.costosApi.listarAsistencias().subscribe({
      next: (lista) => {
        if (lista && Array.isArray(lista)) {
          const normalizadas: AsistenciaJornal[] = lista.map((a: any) => {
            const nom = a.trabajador
              ? `${this.sanitizar(a.trabajador.nombres)} ${this.sanitizar(a.trabajador.apellidos)}`
              : `Trabajador #${a.idTrabajador}`;
            return {
              id_asistencia: a.idAsistencia,
              id_trabajador: a.idTrabajador,
              nombre_trabajador: nom,
              id_ciclo: a.idCiclo,
              fecha_jornada: typeof a.fechaJornada === 'string' ? a.fechaJornada.split('T')[0] : a.fechaJornada,
              horas_trabajadas: Number(a.horasTrabajadas),
              valor_hora_aplicado: Number(a.valorHoraAplicado),
              monto_devengado: Number(a.montoDevengado),
              modalidad_pago: a.trabajador?.modalidadPago || 'SEMANAL',
              estado_pago: a.estadoPago || 'PENDIENTE'
            };
          });
          this.erpService.setAsistencias(normalizadas);
        }
      },
      error: (err) => {
        console.warn('⚠️ No se pudo obtener asistencias del backend:', err);
      }
    });
  }

  onTrabajadorSeleccionado(): void {
    const id = Number(this.asistenciaForm.get('id_trabajador')?.value);
    const trabajador = this.trabajadores().find((t) => t.idTrabajador === id);
    if (trabajador) {
      this.asistenciaForm.patchValue({
        valor_hora_aplicado: Number(trabajador.tarifaBase) || 4500,
        modalidad_pago: trabajador.modalidadPago || 'SEMANAL'
      });
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrarModal();
    this.cerrarModalTrabajador();
    this.cancelarDespagar();
  }

  seleccionarMes(nuevoMes: string): void {
    if (!nuevoMes) return;
    this.verTodosMeses.set(false);
    this.mesSeleccionado.set(nuevoMes);
  }

  get totalDevengado(): number {
    return this.asistenciasFiltradas().reduce((acc, a) => acc + a.monto_devengado, 0);
  }

  calcularDevengadoPrevio(): number {
    const h = Number(this.asistenciaForm.get('horas_trabajadas')?.value || 0);
    const v = Number(this.asistenciaForm.get('valor_hora_aplicado')?.value || 0);
    return h * v;
  }

  abrirModal(): void {
    this.asistenciaEditando.set(null);
    this.modalVisible.set(true);
  }

  cerrarModal(): void {
    this.modalVisible.set(false);
    this.asistenciaEditando.set(null);
  }

  abrirModalTrabajador(t?: TrabajadorDto): void {
    this.mensajeError.set(null);
    if (t) {
      this.trabajadorEditando.set(t);
      this.trabajadorForm.reset({
        rut: t.rut,
        nombres: t.nombres,
        apellidos: t.apellidos,
        cargo: t.cargo,
        modalidadPago: t.modalidadPago,
        tarifaBase: Number(t.tarifaBase) || 4500
      });
    } else {
      this.trabajadorEditando.set(null);
      this.trabajadorForm.reset({
        rut: '',
        nombres: '',
        apellidos: '',
        cargo: 'OPERARIO_CAMPO',
        modalidadPago: 'SEMANAL',
        tarifaBase: 4500
      });
    }
    this.modalTrabajadorVisible.set(true);
  }

  cerrarModalTrabajador(): void {
    this.modalTrabajadorVisible.set(false);
    this.trabajadorEditando.set(null);
  }

  onSubmitTrabajador(): void {
    if (this.trabajadorForm.invalid) {
      this.trabajadorForm.markAllAsTouched();
      return;
    }

    const val = this.trabajadorForm.value;
    const dto: CrearTrabajadorDto = {
      rut: formatearRutChileno(val.rut.trim()),
      nombres: val.nombres.trim(),
      apellidos: val.apellidos.trim(),
      cargo: val.cargo,
      modalidadPago: val.modalidadPago,
      tarifaBase: Number(val.tarifaBase),
      activo: true
    };

    const editando = this.trabajadorEditando();
    if (editando) {
      this.costosApi.actualizarTrabajador(editando.idTrabajador, dto).subscribe({
        next: (act) => {
          this.trabajadores.update((prev) =>
            prev.map((item) => (item.idTrabajador === editando.idTrabajador ? { ...item, ...act } : item))
          );
          this.mensajeExito.set(`Trabajador ${act.nombres} ${act.apellidos} actualizado exitosamente.`);
          this.cerrarModalTrabajador();
          this.cargarAsistencias();
        },
        error: (err) => {
          const msg = err.error?.message || 'Error al actualizar el trabajador.';
          this.mensajeError.set(Array.isArray(msg) ? msg.join(', ') : msg);
        }
      });
      return;
    }

    this.costosApi.crearTrabajador(dto).subscribe({
      next: (nuevo) => {
        this.trabajadores.update((prev) => [...prev, nuevo]);
        this.asistenciaForm.patchValue({
          id_trabajador: nuevo.idTrabajador,
          valor_hora_aplicado: Number(nuevo.tarifaBase),
          modalidad_pago: nuevo.modalidadPago
        });
        this.mensajeExito.set(`Trabajador ${nuevo.nombres} ${nuevo.apellidos} registrado exitosamente.`);
        this.cerrarModalTrabajador();
      },
      error: (err) => {
        const msg = err.error?.message || 'Error al registrar el trabajador.';
        this.mensajeError.set(Array.isArray(msg) ? msg.join(', ') : msg);
      }
    });
  }

  onSubmitAsistencia(): void {
    if (this.asistenciaForm.invalid) {
      this.asistenciaForm.markAllAsTouched();
      return;
    }

    const val = this.asistenciaForm.value;
    const trabajador = this.trabajadores().find((t) => t.idTrabajador === Number(val.id_trabajador));
    const nombre = trabajador ? `${trabajador.nombres} ${trabajador.apellidos}` : `Trabajador #${val.id_trabajador}`;

    const dto: CrearAsistenciaDto = {
      idTrabajador: Number(val.id_trabajador),
      idCiclo: Number(val.id_ciclo),
      fechaJornada: val.fecha_jornada,
      horasTrabajadas: Number(val.horas_trabajadas),
      valorHoraAplicado: Number(val.valor_hora_aplicado)
    };

    const editando = this.asistenciaEditando();
    if (editando) {
      this.costosApi.actualizarAsistencia(editando.id_asistencia, dto).subscribe({
        next: () => {
          this.mensajeExito.set(`Jornal de ${nombre} actualizado con éxito.`);
          this.cerrarModal();
          this.cargarAsistencias();
        },
        error: (err) => {
          if (err.status === 404) {
            this.mensajeError.set(
              `El endpoint 'PATCH /api/costos/asistencias/${editando.id_asistencia}' aún no está habilitado en el backend NestJS. Los cambios no fueron guardados.`
            );
          } else {
            const msg = err.error?.message || 'Error al actualizar el jornal en backend.';
            this.mensajeError.set(Array.isArray(msg) ? msg.join(', ') : msg);
          }
          this.cerrarModal();
        }
      });
      return;
    }

    this.costosApi.registrarAsistencia(dto).subscribe({
      next: () => {
        this.mensajeExito.set(`Jornal de ${nombre} imputado con éxito al Ciclo #${val.id_ciclo}.`);
        this.cerrarModal();
        this.cargarAsistencias();
      },
      error: (err) => {
        const msg = err.error?.message || 'Error al imputar jornada en backend.';
        this.mensajeError.set(Array.isArray(msg) ? msg.join(', ') : msg);
      }
    });
  }

  solicitarDespagar(a: AsistenciaJornal): void {
    this.asistenciaPorDespagar.set(a);
  }

  cancelarDespagar(): void {
    this.asistenciaPorDespagar.set(null);
  }

  confirmarDespagar(): void {
    const a = this.asistenciaPorDespagar();
    if (!a) return;
    this.asistenciaPorDespagar.set(null);
    this.cambiarEstadoPago(a, 'PENDIENTE');
  }

  cambiarEstadoPago(a: AsistenciaJornal, nuevoEstado: 'PAGADO' | 'PENDIENTE' | 'CONCILIADO'): void {
    this.costosApi.actualizarEstadoPago(a.id_asistencia, { estadoPago: nuevoEstado }).subscribe({
      next: () => {
        this.erpService.actualizarEstadoPagoAsistencia(a.id_asistencia, nuevoEstado);
        this.mensajeExito.set(
          nuevoEstado === 'PENDIENTE'
            ? `Pago de la jornada de ${a.nombre_trabajador} revertido a PENDIENTE.`
            : `Jornada de ${a.nombre_trabajador} marcada como ${nuevoEstado}.`
        );
      },
      error: (err) => {
        const msg = err.error?.message || 'Error al actualizar estado en backend.';
        this.mensajeError.set(Array.isArray(msg) ? msg.join(', ') : msg);
      }
    });
  }
}
