import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { AuthService } from '../../core/services/auth.service';
import { ErpDataService } from '../../core/services/erp-data.service';
import { DashboardApiService } from '../../core/services/dashboard-api.service';
import { WeatherService } from '../../core/services/weather.service';
import {
  DashboardKpisDto,
  DashboardGraficosDto,
  ProyeccionCicloDto
} from '../../core/models/dtos';

export type PeriodoGrafico =
  | 'DIARIO'
  | 'MENSUAL'
  | 'ULTIMOS_7_DIAS'
  | 'ULTIMOS_30_DIAS'
  | 'ULTIMOS_3_MESES'
  | 'ULTIMOS_6_MESES'
  | 'ULTIMOS_12_MESES';

/**
 * Panel de Control Ejecutivo & Analytics.
 * Consolida métricas directivas, gráficos Chart.js con selector temporal de período/fecha
 * e inferencia predictiva de rendimiento y riesgo agroclimático de ciclos activos.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, BaseChartDirective],
  templateUrl: './dashboard.component.html'
})
export class DashboardComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly erpService = inject(ErpDataService);
  readonly weatherService = inject(WeatherService);
  private readonly dashboardApi = inject(DashboardApiService);

  readonly cargando = signal<boolean>(false);
  readonly kpisApi = signal<DashboardKpisDto | null>(null);
  readonly graficosApi = signal<DashboardGraficosDto | null>(null);
  readonly proyeccionesApi = signal<ProyeccionCicloDto[]>([]);

  // Selector de período y fecha para filtrar los gráficos
  private readonly hoyIso = new Date().toISOString().split('T')[0];
  readonly periodoSeleccionado = signal<PeriodoGrafico>('MENSUAL');
  readonly mesSeleccionado = signal<string>(this.hoyIso.slice(0, 7)); // YYYY-MM
  readonly fechaReferencia = signal<string>(this.hoyIso); // YYYY-MM-DD

  // Rango de fechas derivado según período y fecha seleccionados
  readonly rangoFechas = computed(() => {
    const periodo = this.periodoSeleccionado();
    const refStr = periodo === 'MENSUAL' ? `${this.mesSeleccionado()}-01` : this.fechaReferencia();
    const ref = new Date(`${refStr}T00:00:00`);

    let inicio = new Date(ref);
    let fin = new Date(ref);

    switch (periodo) {
      case 'DIARIO':
        break;
      case 'MENSUAL': {
        const [y, m] = this.mesSeleccionado().split('-').map(Number);
        inicio = new Date(y, (m || 1) - 1, 1);
        fin = new Date(y, m || 1, 0);
        break;
      }
      case 'ULTIMOS_7_DIAS':
        inicio.setDate(fin.getDate() - 6);
        break;
      case 'ULTIMOS_30_DIAS':
        inicio.setDate(fin.getDate() - 29);
        break;
      case 'ULTIMOS_3_MESES':
        inicio.setMonth(fin.getMonth() - 3);
        break;
      case 'ULTIMOS_6_MESES':
        inicio.setMonth(fin.getMonth() - 6);
        break;
      case 'ULTIMOS_12_MESES':
        inicio.setMonth(fin.getMonth() - 12);
        break;
    }

    const fmt = (d: Date) => d.toISOString().split('T')[0];
    return {
      inicioIso: fmt(inicio),
      finIso: fmt(fin),
      mesInicio: fmt(inicio).slice(0, 7),
      mesFin: fmt(fin).slice(0, 7)
    };
  });

  readonly etiquetaPeriodoCorto = computed(() => {
    switch (this.periodoSeleccionado()) {
      case 'DIARIO': return 'Diario';
      case 'MENSUAL': return 'Mensual';
      case 'ULTIMOS_7_DIAS': return 'Últimos 7 días';
      case 'ULTIMOS_30_DIAS': return 'Últimos 30 días';
      case 'ULTIMOS_3_MESES': return 'Últimos 3 meses';
      case 'ULTIMOS_6_MESES': return 'Últimos 6 meses';
      case 'ULTIMOS_12_MESES': return 'Últimos 12 meses';
    }
  });

  readonly etiquetaRangoActivo = computed(() => {
    const r = this.rangoFechas();
    if (this.periodoSeleccionado() === 'MENSUAL') {
      const [y, m] = this.mesSeleccionado().split('-');
      return `Mensual (${m}/${y})`;
    }
    if (this.periodoSeleccionado() === 'DIARIO') {
      return `Día ${this.fechaReferencia()}`;
    }
    return `${this.etiquetaPeriodoCorto()} (${r.inicioIso} al ${r.finIso})`;
  });

  // Opciones globales de configuración de Chart.js
  readonly opcionesBarVertical: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11, family: 'Inter, system-ui, sans-serif' } } },
      tooltip: { padding: 8, cornerRadius: 8 }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 10 } } },
      y: { grid: { color: 'rgba(226, 232, 240, 0.6)' }, ticks: { font: { size: 10 } } }
    }
  };

  readonly opcionesDoughnut: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
      tooltip: { padding: 8, cornerRadius: 8 }
    },
    cutout: '65%'
  };

  readonly opcionesLineClima: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
      tooltip: { padding: 8, cornerRadius: 8 }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 10 } } },
      y: { grid: { color: 'rgba(226, 232, 240, 0.6)' }, ticks: { font: { size: 10 } } }
    }
  };

  // ==========================================
  // SEÑALES DERIVADAS DE KPIS DIRECTIVOS
  // ==========================================

  readonly kpisProduccion = computed(() => {
    const api = this.kpisApi()?.produccion;
    if (api) return api;

    const naves = this.erpService.naves();
    const superficie = naves.reduce((acc, n) => acc + n.superficie_m2, 0);
    const cosechas = this.erpService.cosechas();
    const kilosTotales = cosechas.reduce((acc, c) => acc + (c.kilos_netos || 0), 0);
    const kilosDisp = cosechas.reduce((acc, c) => acc + c.kilos_disponibles_venta, 0);

    return {
      totalNaves: naves.length,
      navesEnCultivo: naves.filter((n) => n.estado === 'EN_CULTIVO').length,
      navesDisponibles: naves.filter((n) => n.estado === 'DISPONIBLE').length,
      navesEnMantencion: naves.filter((n) => n.estado === 'MANTENCION').length,
      superficieTotalM2: superficie,
      ciclosActivosCount: this.erpService.ciclosActivos().length,
      kilosCosechadosTotales: kilosTotales,
      kilosDisponiblesVenta: kilosDisp,
      rendimientoMedioM2: superficie > 0 ? Number((kilosTotales / superficie).toFixed(2)) : 0
    };
  });

  readonly kpisCostos = computed(() => {
    const api = this.kpisApi()?.costos;
    if (api) return api;

    const asistencias = this.erpService.asistencias();
    const manoObra = asistencias.reduce((acc, a) => acc + a.monto_devengado, 0);
    const insumos = this.erpService.movimientosBodega()
      .filter((m) => m.tipo_movimiento === 'SALIDA_LABOR' || m.tipo_movimiento === 'AJUSTE_MERMA')
      .reduce((acc, m) => acc + m.monto_total_movimiento, 0);
    const indirectos = this.erpService.costosIndirectos().reduce((acc, c) => acc + c.monto_total_prorrateado, 0);
    const total = manoObra + insumos + indirectos;
    const kilos = this.kpisProduccion().kilosCosechadosTotales;

    return {
      costoTotalAcumuladoCLP: total,
      costoPromedioPonderadoKg: kilos > 0 ? Math.round(total / kilos) : 650,
      desgloseEstructura: {
        insumosAgricolasCLP: insumos,
        manoObraDevengadaCLP: manoObra,
        costosIndirectosCLP: indirectos
      }
    };
  });

  readonly kpisComercial = computed(() => {
    const api = this.kpisApi()?.comercial;
    if (api) return api;

    const ventas = this.erpService.ventas();
    const totalIngresos = ventas.reduce((acc, v) => acc + v.monto_total_ingreso, 0);
    const margenTotal = ventas.reduce((acc, v) => acc + v.margen_bruto_operativo, 0);
    const kilos = ventas.reduce((acc, v) => acc + v.kilos_vendidos, 0);

    return {
      totalNotasVenta: ventas.length,
      kilosVendidosTotales: kilos,
      ingresosTotalesCLP: totalIngresos,
      margenBrutoTotalCLP: margenTotal,
      margenBrutoPromedioPct: totalIngresos > 0 ? Math.round((margenTotal / totalIngresos) * 100) : 45,
      despacho: {
        pendientes: ventas.filter((v) => v.estado_despacho === 'PENDIENTE').length,
        despachados: ventas.filter((v) => v.estado_despacho === 'DESPACHADO').length,
        entregados: ventas.filter((v) => v.estado_despacho === 'ENTREGADO').length
      }
    };
  });

  readonly kpisAlertas = computed(() => {
    const api = this.kpisApi()?.alertasYRiesgo;
    if (api) return api;

    const pronostico = this.weatherService.pronostico7Dias();
    const diasHelada = pronostico.filter((d) => d.temp_minima_c < 2.0).length;

    return {
      alertasStockCriticoAbiertas: this.erpService.insumosCriticos().length,
      alertasHeladaAbiertas: diasHelada > 0 ? 1 : 0,
      diasConRiesgoHeladaProximos7Dias: diasHelada,
      alertaHeladaActivaInminente: diasHelada > 0
    };
  });

  readonly alertaHeladaInminente = computed(() => this.kpisAlertas().alertaHeladaActivaInminente);
  readonly alertaStockInminente = computed(() => this.kpisAlertas().alertasStockCriticoAbiertas > 0);

  // ==========================================
  // CONFIGURACIÓN DE DATASETS PARA CHART.JS (REACTIVOS AL SELECTOR TEMPORAL)
  // ==========================================

  readonly dataGraficoRendimiento = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rango = this.rangoFechas();
    const cosechasLocales = this.erpService.cosechas();

    if (cosechasLocales.length > 0) {
      const naves = this.erpService.naves();
      const labels = naves.map((n) => `${n.codigo_nave} - ${n.nombre}`);
      const superficies = naves.map((n) => n.superficie_m2);
      const kilos = naves.map((n) => {
        const cos = cosechasLocales.filter((c) => {
          const ciclo = this.erpService.ciclos().find((ci) => ci.id_ciclo === c.id_ciclo);
          const f = (c.fecha_cosecha || '').slice(0, 10);
          const enRango = !f || (f >= rango.inicioIso && f <= rango.finIso);
          return ciclo?.id_nave === n.id_nave && enRango;
        });
        return cos.reduce((acc, c) => acc + (c.kilos_netos || 0), 0);
      });

      return {
        labels,
        datasets: [
          {
            label: 'Kilos Cosechados (Kg)',
            data: kilos,
            backgroundColor: 'rgba(16, 185, 129, 0.85)',
            borderRadius: 6
          },
          {
            label: 'Superficie (m²)',
            data: superficies,
            backgroundColor: 'rgba(59, 130, 246, 0.65)',
            borderRadius: 6
          }
        ]
      };
    }

    const apiData = this.graficosApi()?.rendimientoPorNave;
    if (apiData) {
      return {
        labels: apiData.labels,
        datasets: apiData.datasets as any
      };
    }

    const naves = this.erpService.naves();
    return {
      labels: naves.map((n) => n.codigo_nave),
      datasets: [
        {
          label: 'Kilos Cosechados (Kg)',
          data: naves.map(() => 0),
          backgroundColor: 'rgba(16, 185, 129, 0.85)',
          borderRadius: 6
        },
        {
          label: 'Superficie (m²)',
          data: naves.map((n) => n.superficie_m2),
          backgroundColor: 'rgba(59, 130, 246, 0.65)',
          borderRadius: 6
        }
      ]
    };
  });

  readonly dataGraficoEvolucionFinanciera = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rango = this.rangoFechas();
    const apiData = this.graficosApi()?.evolucionFinanciera;

    if (apiData && Array.isArray(apiData.labels) && apiData.labels.length > 0) {
      // Filtrar las etiquetas YYYY-MM del backend según el rango seleccionado
      const indicesValidos: number[] = [];
      apiData.labels.forEach((lbl, idx) => {
        const normalizada = String(lbl).trim();
        if (/^\d{4}-\d{2}$/.test(normalizada)) {
          if (normalizada >= rango.mesInicio && normalizada <= rango.mesFin) {
            indicesValidos.push(idx);
          }
        } else {
          indicesValidos.push(idx);
        }
      });

      if (indicesValidos.length > 0) {
        return {
          labels: indicesValidos.map((i) => apiData.labels[i]),
          datasets: apiData.datasets.map((ds: any) => ({
            ...ds,
            data: indicesValidos.map((i) => ds.data[i] ?? 0)
          }))
        };
      }

      // Si no hay ventas en el período seleccionado, mostrar el período con valores en 0
      const etiquetaVacia = this.periodoSeleccionado() === 'MENSUAL'
        ? this.mesSeleccionado()
        : this.etiquetaPeriodoCorto();

      return {
        labels: [etiquetaVacia],
        datasets: apiData.datasets.map((ds: any) => ({
          ...ds,
          data: [0]
        }))
      };
    }

    return {
      labels: [this.mesSeleccionado()],
      datasets: [
        {
          label: 'Ingresos Totales ($)',
          data: [this.kpisComercial().ingresosTotalesCLP || 0],
          backgroundColor: 'rgba(16, 185, 129, 0.85)',
          borderRadius: 6
        },
        {
          label: 'Costos de Venta ($)',
          data: [Math.max(0, (this.kpisComercial().ingresosTotalesCLP || 0) - (this.kpisComercial().margenBrutoTotalCLP || 0))],
          backgroundColor: 'rgba(239, 68, 68, 0.75)',
          borderRadius: 6
        },
        {
          label: 'Margen Bruto ($)',
          data: [this.kpisComercial().margenBrutoTotalCLP || 0],
          backgroundColor: 'rgba(245, 158, 11, 0.9)',
          borderRadius: 6
        }
      ]
    };
  });

  readonly dataGraficoEstructuraCostos = computed<ChartConfiguration<'doughnut'>['data']>(() => {
    const rango = this.rangoFechas();
    const asistencias = this.erpService.asistencias().filter((a) => {
      const f = (a.fecha_jornada || '').slice(0, 10);
      return !f || (f >= rango.inicioIso && f <= rango.finIso);
    });
    const indirectos = this.erpService.costosIndirectos().filter((c) => {
      const f = (c.fecha_imputacion || '').slice(0, 10);
      return !f || (f >= rango.inicioIso && f <= rango.finIso);
    });
    const insumosMov = this.erpService.movimientosBodega().filter((m) => {
      const f = (m.fecha_movimiento || '').slice(0, 10);
      return (
        (m.tipo_movimiento === 'SALIDA_LABOR' || m.tipo_movimiento === 'AJUSTE_MERMA') &&
        (!f || (f >= rango.inicioIso && f <= rango.finIso))
      );
    });

    const moLocal = asistencias.reduce((acc, a) => acc + a.monto_devengado, 0);
    const indLocal = indirectos.reduce((acc, c) => acc + c.monto_total_prorrateado, 0);
    const insLocal = insumosMov.reduce((acc, m) => acc + m.monto_total_movimiento, 0);

    if (moLocal + indLocal + insLocal > 0) {
      return {
        labels: ['Insumos Agrícolas', 'Mano de Obra Directa', 'Costos Indirectos y Prorrateo'],
        datasets: [
          {
            data: [insLocal, moLocal, indLocal],
            backgroundColor: ['#3B82F6', '#10B981', '#8B5CF6'],
            hoverOffset: 6
          }
        ]
      };
    }

    const apiData = this.graficosApi()?.estructuraCostos;
    if (apiData) {
      return {
        labels: apiData.labels,
        datasets: apiData.datasets as any
      };
    }

    const c = this.kpisCostos().desgloseEstructura;
    return {
      labels: ['Insumos Agrícolas', 'Mano de Obra Directa', 'Costos Indirectos y Prorrateo'],
      datasets: [
        {
          data: [c.insumosAgricolasCLP || 0, c.manoObraDevengadaCLP || 0, c.costosIndirectosCLP || 0],
          backgroundColor: ['#3B82F6', '#10B981', '#8B5CF6'],
          hoverOffset: 6
        }
      ]
    };
  });

  readonly dataGraficoClima = computed<ChartConfiguration<'line'>['data']>(() => {
    const apiData = this.graficosApi()?.pronosticoClimatico;
    if (apiData) {
      if (this.periodoSeleccionado() === 'DIARIO') {
        const idx = apiData.labels.findIndex((l) => String(l).startsWith(this.fechaReferencia()));
        if (idx >= 0) {
          return {
            labels: [apiData.labels[idx]],
            datasets: apiData.datasets.map((ds: any) => ({
              ...ds,
              data: [ds.data[idx]]
            }))
          };
        }
      }
      return {
        labels: apiData.labels,
        datasets: apiData.datasets as any
      };
    }

    const pronostico = this.weatherService.pronostico7Dias();
    const labels = pronostico.map((d) => d.fecha_pronostico);
    const maxs = pronostico.map((d) => d.temp_maxima_c);
    const mins = pronostico.map((d) => d.temp_minima_c);
    const umbral = pronostico.map(() => 2.0);

    return {
      labels,
      datasets: [
        {
          label: 'Temp. Máxima (°C)',
          data: maxs,
          borderColor: 'rgb(249, 115, 22)',
          backgroundColor: 'rgba(249, 115, 22, 0.1)',
          tension: 0.3,
          fill: true
        },
        {
          label: 'Temp. Mínima (°C)',
          data: mins,
          borderColor: 'rgb(6, 182, 212)',
          backgroundColor: 'rgba(6, 182, 212, 0.1)',
          tension: 0.3,
          fill: true
        },
        {
          label: 'Umbral Crítico Helada (2.0°C)',
          data: umbral,
          borderColor: 'rgb(239, 68, 68)',
          borderDash: [6, 6],
          pointRadius: 0,
          fill: false
        }
      ]
    };
  });

  // ==========================================
  // PROYECCIONES PREDICTIVAS
  // ==========================================

  readonly proyeccionesList = computed<ProyeccionCicloDto[]>(() => {
    if (this.proyeccionesApi().length > 0) {
      return this.proyeccionesApi();
    }

    const ciclosActivos = this.erpService.ciclosActivos();
    const hayHelada = this.kpisAlertas().diasConRiesgoHeladaProximos7Dias > 0;

    return ciclosActivos.map((c) => {
      const nave = this.erpService.naves().find((n) => n.id_nave === c.id_nave);
      const m2 = nave?.superficie_m2 || 1000;
      const rendimientoEst = Math.round(m2 * (c.variedad.includes('Cherry') ? 14.5 : 17.0));
      const costoCierre = Math.round(rendimientoEst * 510);

      return {
        idCiclo: c.id_ciclo,
        variedad: c.variedad,
        temporada: 'PRIMAVERA 2026',
        nave: nave ? `${nave.codigo_nave} - ${nave.nombre}` : `Nave #${c.id_nave}`,
        superficieM2: m2,
        rendimientoKgEstimado: rendimientoEst,
        costoCierreEstimado: costoCierre,
        costoEstimadoPorKg: Math.round(costoCierre / rendimientoEst),
        nivelRiesgoClimatico: hayHelada ? 'ALTO' : 'BAJO',
        versionModelo: 'PredIA-ML-v1.2',
        recomendacionAgroclimatica: hayHelada
          ? 'Riesgo alto de helada en los próximos 7 días. Activar calefacción térmica en la nave y revisar cortinas perimetrales.'
          : 'Condiciones térmicas óptimas. Mantener programa estándar de ventilación diurna y fertirriego.'
      };
    });
  });

  ngOnInit(): void {
    this.recargarDashboard();
  }

  cambiarPeriodo(periodo: PeriodoGrafico): void {
    this.periodoSeleccionado.set(periodo);
  }

  recargarDashboard(): void {
    this.cargando.set(true);

    this.dashboardApi.obtenerConsolidadoEjecutivo().subscribe({
      next: (res) => {
        if (res) {
          if (res.kpisDirectivos) this.kpisApi.set(res.kpisDirectivos);
          if (res.graficosChartJs) this.graficosApi.set(res.graficosChartJs);
          if (res.proyeccionesPredictivas) this.proyeccionesApi.set(res.proyeccionesPredictivas);
        }
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
      }
    });

    this.weatherService.cargarPronostico();
  }

  getClaseBadgeRiesgo(nivel: string): string {
    switch (nivel) {
      case 'ALTO':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      case 'MEDIO':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'BAJO':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  }
}
