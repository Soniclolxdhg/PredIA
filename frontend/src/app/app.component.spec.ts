import { TestBed } from '@angular/core/testing';
import { DecimalPipe, registerLocaleData } from '@angular/common';
import localeEsCl from '@angular/common/locales/es-CL';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

registerLocaleData(localeEsCl);

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have the 'frontend' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('frontend');
  });

  it('should render router-outlet', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });

  it('debe formatear montos en pesos chilenos (es-CL) con punto de miles y sin decimales', () => {
    const pipe = new DecimalPipe('es-CL');
    expect(pipe.transform(1535000, '1.0-0')).toBe('1.535.000');
    expect(pipe.transform(103333.33, '1.0-0')).toBe('103.333');
    expect(pipe.transform(109090.91, '1.0-0')).toBe('109.091');
  });
});
