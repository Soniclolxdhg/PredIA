import { Component, OnInit, inject, signal, computed, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  CatalogosService,
  CatalogoEstructura,
  CatalogoVariedad,
  CatalogoUnidadMedida,
  MagnitudUnidad
} from '../../core/services/catalogos.service';
import { AuthService } from '../../core/services/auth.service';

/**
 * Componente Mantenedor de Catálogos Maestros (Estructuras, Variedades y Unidades de Medida).
 * Conectado en tiempo real con la API REST NestJS (/api/catalogos/*).
 * Acceso exclusivo de edición para perfil ADMINISTRADOR.
 */
@Component({
  selector: 'app-admin-catalogos',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './catalogos.component.html'
})
export class CatalogosComponent implements OnInit {
  readonly catalogosService = inject(CatalogosService);
  readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  // Rol RBAC: Solo ADMINISTRADOR puede editar catálogos
  readonly esAdmin = computed(() => this.authService.currentUser()?.rol === 'ADMINISTRADOR');

  readonly pestanaActiva = signal<'ESTRUCTURAS' | 'VARIEDADES' | 'UNIDADES_MEDIDA'>('ESTRUCTURAS');
  readonly busqueda = signal<string>('');
  readonly guardando = signal<boolean>(false);
  readonly sembrando = signal<boolean>(false);

  // Modales y estado de edición
  readonly modalEstructuraAbierto = signal<boolean>(false);
  readonly estructuraEditando = signal<CatalogoEstructura | null>(null);

  readonly modalVariedadAbierto = signal<boolean>(false);
  readonly variedadEditando = signal<CatalogoVariedad | null>(null);

  readonly modalUnidadAbierto = signal<boolean>(false);
  readonly unidadEditando = signal<CatalogoUnidadMedida | null>(null);

  readonly mensajeExito = signal<string | null>(null);
  readonly mensajeError = signal<string | null>(null);

  readonly estructuraForm: FormGroup = this.fb.group({
    codigo: [''],
    nombre: ['', [Validators.required, Validators.minLength(2)]],
    descripcion: [''],
    activo: [true]
  });

  readonly variedadForm: FormGroup = this.fb.group({
    nombre: ['', [Validators.required, Validators.minLength(2)]],
    especie: [''],
    descripcion: [''],
    activo: [true]
  });

  readonly unidadMedidaForm: FormGroup = this.fb.group({
    codigo: [''],
    nombre: ['', [Validators.required, Validators.minLength(2)]],
    simbolo: ['', [Validators.required, Validators.minLength(1), Validators.maxLength(15)]],
    magnitud: ['MASA' as MagnitudUnidad, [Validators.required]],
    activo: [true]
  });

  readonly estructurasFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const lista = this.catalogosService.estructuras();
    if (!q) return lista;
    return lista.filter(
      (e) =>
        e.nombre.toLowerCase().includes(q) ||
        e.descripcion.toLowerCase().includes(q) ||
        e.codigo.toLowerCase().includes(q)
    );
  });

  readonly variedadesFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const lista = this.catalogosService.variedades();
    if (!q) return lista;
    return lista.filter(
      (v) =>
        v.nombre.toLowerCase().includes(q) ||
        v.especie.toLowerCase().includes(q) ||
        v.descripcion.toLowerCase().includes(q)
    );
  });

  readonly unidadesFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const lista = this.catalogosService.unidadesMedida();
    if (!q) return lista;
    return lista.filter(
      (u) =>
        u.nombre.toLowerCase().includes(q) ||
        u.simbolo.toLowerCase().includes(q) ||
        u.magnitud.toLowerCase().includes(q) ||
        u.codigo.toLowerCase().includes(q)
    );
  });

  ngOnInit(): void {
    this.catalogosService.cargarTodos().subscribe();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrarModalEstructura();
    this.cerrarModalVariedad();
    this.cerrarModalUnidad();
  }

  cambiarPestana(p: 'ESTRUCTURAS' | 'VARIEDADES' | 'UNIDADES_MEDIDA'): void {
    this.pestanaActiva.set(p);
    this.busqueda.set('');
    this.mensajeError.set(null);
  }

  // ==========================================
  // A) ESTRUCTURAS
  // ==========================================

  abrirModalEstructura(est?: CatalogoEstructura): void {
    if (!this.esAdmin()) return;
    this.mensajeError.set(null);
    if (est) {
      this.estructuraEditando.set(est);
      this.estructuraForm.reset({
        codigo: est.codigo,
        nombre: est.nombre,
        descripcion: est.descripcion,
        activo: est.activo
      });
    } else {
      this.estructuraEditando.set(null);
      this.estructuraForm.reset({
        codigo: '',
        nombre: '',
        descripcion: '',
        activo: true
      });
    }
    this.modalEstructuraAbierto.set(true);
  }

  cerrarModalEstructura(): void {
    this.modalEstructuraAbierto.set(false);
    this.estructuraEditando.set(null);
  }

  onSubmitEstructura(): void {
    if (!this.esAdmin() || this.estructuraForm.invalid) {
      this.estructuraForm.markAllAsTouched();
      return;
    }

    const val = this.estructuraForm.value;
    const editando = this.estructuraEditando();
    this.guardando.set(true);
    this.mensajeError.set(null);

    const obs = editando
      ? this.catalogosService.actualizarEstructura(editando.idEstructura, val)
      : this.catalogosService.crearEstructura(val);

    obs.subscribe((res) => {
      this.guardando.set(false);
      if (res.exito) {
        this.mensajeExito.set(res.mensaje);
        this.cerrarModalEstructura();
      } else {
        this.mensajeError.set(res.mensaje);
      }
    });
  }

  alternarEstadoEstructura(e: CatalogoEstructura): void {
    if (!this.esAdmin()) return;
    this.catalogosService.actualizarEstructura(e.idEstructura, { activo: !e.activo }).subscribe((res) => {
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  eliminarEstructura(e: CatalogoEstructura): void {
    if (!this.esAdmin()) return;
    this.catalogosService.eliminarEstructura(e.idEstructura).subscribe((res) => {
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  sembrarEstructuras(): void {
    if (!this.esAdmin()) return;
    this.sembrando.set(true);
    this.catalogosService.sembrarEstructuras().subscribe((res) => {
      this.sembrando.set(false);
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  // ==========================================
  // B) VARIEDADES
  // ==========================================

  abrirModalVariedad(v?: CatalogoVariedad): void {
    if (!this.esAdmin()) return;
    this.mensajeError.set(null);
    if (v) {
      this.variedadEditando.set(v);
      this.variedadForm.reset({
        nombre: v.nombre,
        especie: v.especie,
        descripcion: v.descripcion,
        activo: v.activo
      });
    } else {
      this.variedadEditando.set(null);
      this.variedadForm.reset({
        nombre: '',
        especie: '',
        descripcion: '',
        activo: true
      });
    }
    this.modalVariedadAbierto.set(true);
  }

  cerrarModalVariedad(): void {
    this.modalVariedadAbierto.set(false);
    this.variedadEditando.set(null);
  }

  onSubmitVariedad(): void {
    if (!this.esAdmin() || this.variedadForm.invalid) {
      this.variedadForm.markAllAsTouched();
      return;
    }

    const val = this.variedadForm.value;
    const editando = this.variedadEditando();
    this.guardando.set(true);
    this.mensajeError.set(null);

    const obs = editando
      ? this.catalogosService.actualizarVariedad(editando.idVariedad, val)
      : this.catalogosService.crearVariedad(val);

    obs.subscribe((res) => {
      this.guardando.set(false);
      if (res.exito) {
        this.mensajeExito.set(res.mensaje);
        this.cerrarModalVariedad();
      } else {
        this.mensajeError.set(res.mensaje);
      }
    });
  }

  alternarEstadoVariedad(v: CatalogoVariedad): void {
    if (!this.esAdmin()) return;
    this.catalogosService.actualizarVariedad(v.idVariedad, { activo: !v.activo }).subscribe((res) => {
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  eliminarVariedad(v: CatalogoVariedad): void {
    if (!this.esAdmin()) return;
    this.catalogosService.eliminarVariedad(v.idVariedad).subscribe((res) => {
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  sembrarVariedades(): void {
    if (!this.esAdmin()) return;
    this.sembrando.set(true);
    this.catalogosService.sembrarVariedades().subscribe((res) => {
      this.sembrando.set(false);
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  // ==========================================
  // C) UNIDADES DE MEDIDA
  // ==========================================

  abrirModalUnidad(u?: CatalogoUnidadMedida): void {
    if (!this.esAdmin()) return;
    this.mensajeError.set(null);
    if (u) {
      this.unidadEditando.set(u);
      this.unidadMedidaForm.reset({
        codigo: u.codigo,
        nombre: u.nombre,
        simbolo: u.simbolo,
        magnitud: u.magnitud,
        activo: u.activo
      });
    } else {
      this.unidadEditando.set(null);
      this.unidadMedidaForm.reset({
        codigo: '',
        nombre: '',
        simbolo: '',
        magnitud: 'MASA',
        activo: true
      });
    }
    this.modalUnidadAbierto.set(true);
  }

  cerrarModalUnidad(): void {
    this.modalUnidadAbierto.set(false);
    this.unidadEditando.set(null);
  }

  onSubmitUnidad(): void {
    if (!this.esAdmin() || this.unidadMedidaForm.invalid) {
      this.unidadMedidaForm.markAllAsTouched();
      return;
    }

    const val = this.unidadMedidaForm.value;
    const editando = this.unidadEditando();
    this.guardando.set(true);
    this.mensajeError.set(null);

    const obs = editando
      ? this.catalogosService.actualizarUnidadMedida(editando.idUnidad, val)
      : this.catalogosService.crearUnidadMedida(val);

    obs.subscribe((res) => {
      this.guardando.set(false);
      if (res.exito) {
        this.mensajeExito.set(res.mensaje);
        this.cerrarModalUnidad();
      } else {
        this.mensajeError.set(res.mensaje);
      }
    });
  }

  alternarEstadoUnidad(u: CatalogoUnidadMedida): void {
    if (!this.esAdmin()) return;
    this.catalogosService.actualizarUnidadMedida(u.idUnidad, { activo: !u.activo }).subscribe((res) => {
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  eliminarUnidad(u: CatalogoUnidadMedida): void {
    if (!this.esAdmin()) return;
    this.catalogosService.eliminarUnidadMedida(u.idUnidad).subscribe((res) => {
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }

  sembrarUnidades(): void {
    if (!this.esAdmin()) return;
    this.sembrando.set(true);
    this.catalogosService.sembrarUnidades().subscribe((res) => {
      this.sembrando.set(false);
      if (res.exito) this.mensajeExito.set(res.mensaje);
      else this.mensajeError.set(res.mensaje);
    });
  }
}
