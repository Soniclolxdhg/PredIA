import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CatalogosService } from './catalogos.service';
import { CATALOGOS_ENDPOINTS } from '../constants/catalogos.endpoints';
import { environment } from '../../../environments/environment';

describe('CatalogosService (Integración Real API)', () => {
  let service: CatalogosService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        CatalogosService,
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });

    service = TestBed.inject(CatalogosService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe consultar estructuras desde GET /catalogos/estructuras y poblar la señal', () => {
    const mockEstructuras = [
      { idEstructura: 1, codigo: 'EST-01', nombre: 'Multitúnel Metal', descripcion: 'Metálica', activo: true, navesEnUso: 2 }
    ];

    service.cargarEstructuras().subscribe((res) => {
      expect(res.length).toBe(1);
      expect(service.estructuras()[0].codigo).toBe('EST-01');
      expect(service.estructuras()[0].navesEnUso).toBe(2);
    });

    const req = httpMock.expectOne(`${environment.apiUrl}${CATALOGOS_ENDPOINTS.ESTRUCTURAS}`);
    expect(req.request.method).toBe('GET');
    req.flush(mockEstructuras);
  });

  it('debe crear una variedad agrícola mediante POST /catalogos/variedades', () => {
    const mockCreada = {
      idVariedad: 5,
      nombre: 'Tomate Cherry',
      especie: 'Tomate',
      descripcion: 'Alto Brix',
      activo: true,
      ciclosEnUso: 0
    };

    service.crearVariedad({ nombre: 'Tomate Cherry', especie: 'Tomate', descripcion: 'Alto Brix' }).subscribe((res) => {
      expect(res.exito).toBeTrue();
      expect(service.variedades().some((v) => v.nombre === 'Tomate Cherry')).toBeTrue();
    });

    const req = httpMock.expectOne(`${environment.apiUrl}${CATALOGOS_ENDPOINTS.VARIEDADES}`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.nombre).toBe('Tomate Cherry');
    req.flush(mockCreada);
  });

  it('debe actualizar el estado de una unidad de medida mediante PATCH /catalogos/unidades/:id', () => {
    service.unidadesMedida.set([
      { idUnidad: 1, codigo: 'MED-01', nombre: 'Kilogramos', simbolo: 'Kg', magnitud: 'MASA', activo: true, insumosEnUso: 0 }
    ]);

    service.actualizarUnidadMedida(1, { activo: false }).subscribe((res) => {
      expect(res.exito).toBeTrue();
      expect(service.unidadesMedida()[0].activo).toBeFalse();
    });

    const req = httpMock.expectOne(`${environment.apiUrl}${CATALOGOS_ENDPOINTS.UNIDAD_POR_ID(1)}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ activo: false });
    req.flush({
      idUnidad: 1,
      codigo: 'MED-01',
      nombre: 'Kilogramos',
      simbolo: 'Kg',
      magnitud: 'MASA',
      activo: false,
      insumosEnUso: 0
    });
  });
});
