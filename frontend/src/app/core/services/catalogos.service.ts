import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, map, tap, catchError, forkJoin } from 'rxjs';
import { AuthService } from './auth.service';
import { CATALOGOS_ENDPOINTS } from '../constants/catalogos.endpoints';

export interface CatalogoEstructura {
  idEstructura: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  navesEnUso: number;
}

export interface CrearEstructuraCatalogoDto {
  codigo?: string;
  nombre: string;
  descripcion?: string;
  activo?: boolean;
}

export interface CatalogoVariedad {
  idVariedad: number;
  nombre: string;
  especie: string;
  descripcion: string;
  activo: boolean;
  ciclosEnUso: number;
}

export interface CrearVariedadCatalogoDto {
  nombre: string;
  especie?: string;
  descripcion?: string;
  activo?: boolean;
}

export type MagnitudUnidad = 'MASA' | 'VOLUMEN' | 'CANTIDAD' | 'EMPAQUE' | 'UNIDAD';

export interface CatalogoUnidadMedida {
  idUnidad: number;
  codigo: string;
  nombre: string;
  simbolo: string;
  magnitud: MagnitudUnidad;
  activo: boolean;
  insumosEnUso: number;
}

export interface CrearUnidadCatalogoDto {
  codigo?: string;
  nombre: string;
  simbolo: string;
  magnitud: MagnitudUnidad;
  activo?: boolean;
}

export interface OperacionCatalogoResult {
  exito: boolean;
  mensaje: string;
}

/**
 * Servicio central de Catálogos Maestros (Estructuras, Unidades de Medida y Variedades Agrícolas).
 * Conectado directamente a los endpoints REST reales en NestJS (/api/catalogos/*).
 */
@Injectable({
  providedIn: 'root'
})
export class CatalogosService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  readonly cargando = signal<boolean>(false);

  // Listas reactivas cargadas desde el backend
  readonly estructuras = signal<CatalogoEstructura[]>([]);
  readonly variedades = signal<CatalogoVariedad[]>([]);
  readonly unidadesMedida = signal<CatalogoUnidadMedida[]>([]);

  // Vistas filtradas solo activas para selectores operacionales (Naves, Ciclos, Bodega)
  readonly estructurasActivas = computed(() => this.estructuras().filter((e) => e.activo));
  readonly variedadesActivas = computed(() => this.variedades().filter((v) => v.activo));
  readonly unidadesActivas = computed(() => this.unidadesMedida().filter((u) => u.activo));

  private get baseUrl(): string {
    return this.authService.baseUrl();
  }

  constructor() {
    if (this.authService.getToken()) {
      this.cargarTodos().subscribe();
    }
  }

  /**
   * Carga en paralelo los 3 catálogos maestros desde la API real.
   */
  cargarTodos(): Observable<{
    estructuras: CatalogoEstructura[];
    variedades: CatalogoVariedad[];
    unidades: CatalogoUnidadMedida[];
  }> {
    if (!this.authService.getToken()) {
      return of({
        estructuras: this.estructuras(),
        variedades: this.variedades(),
        unidades: this.unidadesMedida()
      });
    }

    this.cargando.set(true);
    return forkJoin({
      estructuras: this.cargarEstructuras(),
      variedades: this.cargarVariedades(),
      unidades: this.cargarUnidades()
    }).pipe(
      tap(() => this.cargando.set(false)),
      catchError(() => {
        this.cargando.set(false);
        return of({
          estructuras: this.estructuras(),
          variedades: this.variedades(),
          unidades: this.unidadesMedida()
        });
      })
    );
  }

  // ==========================================
  // A) TIPOS DE ESTRUCTURA (/catalogos/estructuras)
  // ==========================================

  cargarEstructuras(soloActivas?: boolean, busqueda?: string): Observable<CatalogoEstructura[]> {
    let url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.ESTRUCTURAS}`;
    const params: string[] = [];
    if (soloActivas) params.push('soloActivas=true');
    if (busqueda?.trim()) params.push(`busqueda=${encodeURIComponent(busqueda.trim())}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    return this.http.get<any[]>(url).pipe(
      map((raw) => (Array.isArray(raw) ? raw.map(this.normalizarEstructura) : [])),
      tap((lista) => this.estructuras.set(lista)),
      catchError((err) => {
        console.warn('⚠️ [GET /catalogos/estructuras] Error al consultar estructuras:', err.status);
        return of(this.estructuras());
      })
    );
  }

  crearEstructura(dto: CrearEstructuraCatalogoDto): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.ESTRUCTURAS}`;
    const payload: CrearEstructuraCatalogoDto = {
      nombre: dto.nombre.trim(),
      activo: dto.activo ?? true
    };
    if (dto.codigo?.trim()) payload.codigo = dto.codigo.trim().toUpperCase();
    if (dto.descripcion?.trim()) payload.descripcion = dto.descripcion.trim();

    return this.http.post<any>(url, payload).pipe(
      map((res) => {
        const nueva = this.normalizarEstructura(res?.estructura || res);
        this.estructuras.update((lista) => [...lista, nueva]);
        return {
          exito: true,
          mensaje: res?.mensaje || `Estructura '${nueva.nombre}' registrada exitosamente.`
        };
      }),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al crear la estructura.') }))
    );
  }

  actualizarEstructura(id: number, dto: Partial<CrearEstructuraCatalogoDto>): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.ESTRUCTURA_POR_ID(id)}`;
    const payload: Partial<CrearEstructuraCatalogoDto> = {};
    if (dto.codigo !== undefined && dto.codigo.trim()) payload.codigo = dto.codigo.trim().toUpperCase();
    if (dto.nombre !== undefined) payload.nombre = dto.nombre.trim();
    if (dto.descripcion !== undefined) payload.descripcion = dto.descripcion.trim();
    if (dto.activo !== undefined) payload.activo = dto.activo;

    return this.http.patch<any>(url, payload).pipe(
      map((res) => {
        const act = this.normalizarEstructura(res?.estructura || res);
        this.estructuras.update((lista) =>
          lista.map((e) => (e.idEstructura === id ? { ...e, ...act } : e))
        );
        return {
          exito: true,
          mensaje: res?.mensaje || `Estructura '${act.nombre}' actualizada correctamente.`
        };
      }),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al actualizar la estructura.') }))
    );
  }

  eliminarEstructura(id: number): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.ESTRUCTURA_POR_ID(id)}`;
    return this.http.delete<any>(url).pipe(
      tap(() => this.cargarEstructuras().subscribe()),
      map((res) => ({
        exito: true,
        mensaje: res?.mensaje || 'Estructura eliminada o desactivada correctamente.'
      })),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al eliminar la estructura.') }))
    );
  }

  sembrarEstructuras(): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.ESTRUCTURAS_SEMBRAR}`;
    return this.http.post<any>(url, {}).pipe(
      tap(() => this.cargarEstructuras().subscribe()),
      map((res) => ({
        exito: true,
        mensaje: res?.mensaje || 'Estructuras base cargadas exitosamente.'
      })),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al sembrar estructuras base.') }))
    );
  }

  // ==========================================
  // B) UNIDADES DE MEDIDA (/catalogos/unidades)
  // ==========================================

  cargarUnidades(soloActivas?: boolean, busqueda?: string): Observable<CatalogoUnidadMedida[]> {
    let url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.UNIDADES}`;
    const params: string[] = [];
    if (soloActivas) params.push('soloActivas=true');
    if (busqueda?.trim()) params.push(`busqueda=${encodeURIComponent(busqueda.trim())}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    return this.http.get<any[]>(url).pipe(
      map((raw) => (Array.isArray(raw) ? raw.map(this.normalizarUnidad) : [])),
      tap((lista) => this.unidadesMedida.set(lista)),
      catchError((err) => {
        console.warn('⚠️ [GET /catalogos/unidades] Error al consultar unidades:', err.status);
        return of(this.unidadesMedida());
      })
    );
  }

  crearUnidadMedida(dto: CrearUnidadCatalogoDto): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.UNIDADES}`;
    const payload: CrearUnidadCatalogoDto = {
      nombre: dto.nombre.trim(),
      simbolo: dto.simbolo.trim(),
      magnitud: dto.magnitud,
      activo: dto.activo ?? true
    };
    if (dto.codigo?.trim()) payload.codigo = dto.codigo.trim().toUpperCase();

    return this.http.post<any>(url, payload).pipe(
      map((res) => {
        const nueva = this.normalizarUnidad(res?.unidad || res);
        this.unidadesMedida.update((lista) => [...lista, nueva]);
        return {
          exito: true,
          mensaje: res?.mensaje || `Unidad '${nueva.nombre} (${nueva.simbolo})' registrada exitosamente.`
        };
      }),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al crear la unidad de medida.') }))
    );
  }

  actualizarUnidadMedida(id: number, dto: Partial<CrearUnidadCatalogoDto>): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.UNIDAD_POR_ID(id)}`;
    const payload: Partial<CrearUnidadCatalogoDto> = {};
    if (dto.codigo !== undefined && dto.codigo.trim()) payload.codigo = dto.codigo.trim().toUpperCase();
    if (dto.nombre !== undefined) payload.nombre = dto.nombre.trim();
    if (dto.simbolo !== undefined) payload.simbolo = dto.simbolo.trim();
    if (dto.magnitud !== undefined) payload.magnitud = dto.magnitud;
    if (dto.activo !== undefined) payload.activo = dto.activo;

    return this.http.patch<any>(url, payload).pipe(
      map((res) => {
        const act = this.normalizarUnidad(res?.unidad || res);
        this.unidadesMedida.update((lista) =>
          lista.map((u) => (u.idUnidad === id ? { ...u, ...act } : u))
        );
        return {
          exito: true,
          mensaje: res?.mensaje || `Unidad '${act.nombre}' actualizada correctamente.`
        };
      }),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al actualizar la unidad de medida.') }))
    );
  }

  eliminarUnidadMedida(id: number): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.UNIDAD_POR_ID(id)}`;
    return this.http.delete<any>(url).pipe(
      tap(() => this.cargarUnidades().subscribe()),
      map((res) => ({
        exito: true,
        mensaje: res?.mensaje || 'Unidad de medida eliminada o desactivada correctamente.'
      })),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al eliminar la unidad de medida.') }))
    );
  }

  sembrarUnidades(): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.UNIDADES_SEMBRAR}`;
    return this.http.post<any>(url, {}).pipe(
      tap(() => this.cargarUnidades().subscribe()),
      map((res) => ({
        exito: true,
        mensaje: res?.mensaje || 'Unidades de medida base cargadas exitosamente.'
      })),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al sembrar unidades base.') }))
    );
  }

  // ==========================================
  // C) VARIEDADES AGRÍCOLAS (/catalogos/variedades)
  // ==========================================

  cargarVariedades(soloActivas?: boolean): Observable<CatalogoVariedad[]> {
    let url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.VARIEDADES}`;
    if (soloActivas) url += '?soloActivas=true';

    return this.http.get<any[]>(url).pipe(
      map((raw) => (Array.isArray(raw) ? raw.map(this.normalizarVariedad) : [])),
      tap((lista) => this.variedades.set(lista)),
      catchError((err) => {
        console.warn('⚠️ [GET /catalogos/variedades] Error al consultar variedades:', err.status);
        return of(this.variedades());
      })
    );
  }

  crearVariedad(dto: CrearVariedadCatalogoDto): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.VARIEDADES}`;
    const payload: CrearVariedadCatalogoDto = {
      nombre: dto.nombre.trim(),
      activo: dto.activo ?? true
    };
    if (dto.especie?.trim()) payload.especie = dto.especie.trim();
    if (dto.descripcion?.trim()) payload.descripcion = dto.descripcion.trim();

    return this.http.post<any>(url, payload).pipe(
      map((res) => {
        const nueva = this.normalizarVariedad(res?.variedad || res);
        this.variedades.update((lista) => [...lista, nueva]);
        return {
          exito: true,
          mensaje: res?.mensaje || `Variedad '${nueva.nombre}' registrada exitosamente.`
        };
      }),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al crear la variedad agrícola.') }))
    );
  }

  actualizarVariedad(id: number, dto: Partial<CrearVariedadCatalogoDto>): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.VARIEDAD_POR_ID(id)}`;
    const payload: Partial<CrearVariedadCatalogoDto> = {};
    if (dto.nombre !== undefined) payload.nombre = dto.nombre.trim();
    if (dto.especie !== undefined) payload.especie = dto.especie.trim();
    if (dto.descripcion !== undefined) payload.descripcion = dto.descripcion.trim();
    if (dto.activo !== undefined) payload.activo = dto.activo;

    return this.http.patch<any>(url, payload).pipe(
      map((res) => {
        const act = this.normalizarVariedad(res?.variedad || res);
        this.variedades.update((lista) =>
          lista.map((v) => (v.idVariedad === id ? { ...v, ...act } : v))
        );
        return {
          exito: true,
          mensaje: res?.mensaje || `Variedad '${act.nombre}' actualizada correctamente.`
        };
      }),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al actualizar la variedad.') }))
    );
  }

  eliminarVariedad(id: number): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.VARIEDAD_POR_ID(id)}`;
    return this.http.delete<any>(url).pipe(
      tap(() => this.cargarVariedades().subscribe()),
      map((res) => ({
        exito: true,
        mensaje: res?.mensaje || 'Variedad eliminada o desactivada correctamente.'
      })),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al eliminar la variedad.') }))
    );
  }

  sembrarVariedades(): Observable<OperacionCatalogoResult> {
    const url = `${this.baseUrl}${CATALOGOS_ENDPOINTS.VARIEDADES_SEMBRAR}`;
    return this.http.post<any>(url, {}).pipe(
      tap(() => this.cargarVariedades().subscribe()),
      map((res) => ({
        exito: true,
        mensaje: res?.mensaje || 'Variedades agrícolas base cargadas exitosamente.'
      })),
      catchError((err) => of({ exito: false, mensaje: this.extraerError(err, 'Error al sembrar variedades base.') }))
    );
  }

  // ==========================================
  // NORMALIZADORES Y MANEJO DE ERRORES
  // ==========================================

  private normalizarEstructura = (raw: any): CatalogoEstructura => ({
    idEstructura: Number(raw?.idEstructura ?? raw?.id_estructura ?? raw?.id ?? 0),
    codigo: raw?.codigo ?? '',
    nombre: raw?.nombre ?? '',
    descripcion: raw?.descripcion ?? '',
    activo: raw?.activo !== undefined ? Boolean(raw.activo) : true,
    navesEnUso: Number(raw?.navesEnUso ?? raw?.naves_en_uso ?? 0)
  });

  private normalizarUnidad = (raw: any): CatalogoUnidadMedida => ({
    idUnidad: Number(raw?.idUnidad ?? raw?.id_unidad ?? raw?.id ?? 0),
    codigo: raw?.codigo ?? '',
    nombre: raw?.nombre ?? '',
    simbolo: raw?.simbolo ?? '',
    magnitud: (raw?.magnitud ?? raw?.tipo ?? 'MASA') as MagnitudUnidad,
    activo: raw?.activo !== undefined ? Boolean(raw.activo) : true,
    insumosEnUso: Number(raw?.insumosEnUso ?? raw?.insumos_en_uso ?? 0)
  });

  private normalizarVariedad = (raw: any): CatalogoVariedad => ({
    idVariedad: Number(raw?.idVariedad ?? raw?.id_variedad ?? raw?.id ?? 0),
    nombre: raw?.nombre ?? '',
    especie: raw?.especie ?? '',
    descripcion: raw?.descripcion ?? '',
    activo: raw?.activo !== undefined ? Boolean(raw.activo) : true,
    ciclosEnUso: Number(raw?.ciclosEnUso ?? raw?.ciclos_en_uso ?? 0)
  });

  private extraerError(err: any, fallback: string): string {
    const msg = err?.error?.message;
    if (Array.isArray(msg)) return msg.join(', ');
    if (typeof msg === 'string' && msg.trim()) return msg;
    return fallback;
  }
}
