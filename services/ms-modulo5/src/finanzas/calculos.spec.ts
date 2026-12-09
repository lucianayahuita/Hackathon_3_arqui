import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularExposicion,
  calcularFlujoProyectado,
  calcularMorosidad,
  calcularTir,
  calcularTirDesdeFlujos,
  FondoCandidato,
  PosicionFinanciera,
  seleccionarFondoDisponible,
} from './calculos';

test('calcula TIR positiva coherente con flujos de cartera estándar', () => {
  const posiciones: PosicionFinanciera[] = [
    { creditoId: '1', monto: 1000, tasa: 24, plazoMeses: 6, banda: 'A', estado: 'DESEMBOLSADO', saldo: 1000, pagado: 0, diasMora: 0 },
    { creditoId: '2', monto: 500, tasa: 24, plazoMeses: 6, banda: 'B', estado: 'DESEMBOLSADO', saldo: 500, pagado: 0, diasMora: 0 },
  ];
  const res = calcularTir(posiciones);
  assert.equal(res.calculable, true);
  assert.ok(res.tir > 10 && res.tir < 40, `TIR esperada entre 10 y 40, obtenida ${res.tir}`);
});

test('maneja casos de TIR sin solución (cartera vacía, sin cambio de signo o sin raíz)', () => {
  assert.deepEqual(calcularTir([]), {
    tir: 0,
    calculable: false,
    metodo: 'SIN_SOLUCION',
    motivo: 'Flujos insuficientes para calcular TIR',
  });

  const sinCambioSigno = calcularTirDesdeFlujos([100, 50, 50]);
  assert.equal(sinCambioSigno.calculable, false);
  assert.equal(sinCambioSigno.tir, 0);
  assert.equal(sinCambioSigno.metodo, 'SIN_SOLUCION');

  const todosNegativos = calcularTirDesdeFlujos([-500, -100, -100]);
  assert.equal(todosNegativos.calculable, false);
  assert.equal(todosNegativos.tir, 0);

  // Usa bisección si Newton-Raphson no converge por cambio extremo o flujo irregular
  const biseccion = calcularTirDesdeFlujos([-1000, 100, 200, 1500]);
  assert.equal(biseccion.calculable, true);
  assert.ok(biseccion.tir > 0);
});

test('calcula morosidad por segmento A/B/C/D como saldo en mora entre saldo total', () => {
  const posiciones: PosicionFinanciera[] = [
    { creditoId: '1', monto: 1000, tasa: 18, plazoMeses: 6, banda: 'A', estado: 'DESEMBOLSADO', saldo: 800, pagado: 200, diasMora: 0 },
    { creditoId: '2', monto: 500, tasa: 18, plazoMeses: 6, banda: 'A', estado: 'EN_MORA', saldo: 200, pagado: 300, diasMora: 10 },
    { creditoId: '3', monto: 400, tasa: 28, plazoMeses: 6, banda: 'C', estado: 'EN_MORA', saldo: 400, pagado: 0, diasMora: 20 },
    { creditoId: '4', monto: 300, tasa: 18, plazoMeses: 6, banda: 'A', estado: 'CANCELADO', saldo: 0, pagado: 320, diasMora: 0 },
  ];
  const mora = calcularMorosidad(posiciones);
  assert.equal(mora.saldoEnMora, 600);
  assert.equal(mora.saldoTotal, 1400);
  assert.equal(mora.moraPct, 42.86);

  const segA = mora.porSegmento.find((s) => s.banda === 'A');
  const segC = mora.porSegmento.find((s) => s.banda === 'C');
  const segD = mora.porSegmento.find((s) => s.banda === 'D');
  assert.equal(segA?.moraPct, 20);
  assert.equal(segC?.moraPct, 100);
  assert.equal(segD?.moraPct, 0);
});

test('proyecta flujo de caja a 12 meses ponderado por supervivencia de cada banda', () => {
  const posiciones: PosicionFinanciera[] = [
    { creditoId: '1', monto: 600, tasa: 18, plazoMeses: 6, banda: 'A', estado: 'DESEMBOLSADO', saldo: 600, pagado: 0, diasMora: 0 },
    { creditoId: '2', monto: 600, tasa: 36, plazoMeses: 12, banda: 'D', estado: 'DESEMBOLSADO', saldo: 600, pagado: 0, diasMora: 0 },
  ];
  const flujo = calcularFlujoProyectado(posiciones, 12);
  assert.equal(flujo.length, 12);
  assert.equal(flujo[0].mes, 'Mes 1');
  assert.equal(flujo[11].mes, 'Mes 12');
  assert.ok(flujo[0].monto > flujo[6].monto, 'Los primeros 6 meses incluyen ambos créditos');
  assert.ok(flujo[11].monto > 0, 'El mes 12 conserva el flujo del crédito a 12 meses');
});

test('calcula exposición por banda y selecciona el fondo con mayor capital disponible respetando límites', () => {
  const exposicion = calcularExposicion([
    { creditoId: '1', monto: 600, tasa: 18, plazoMeses: 6, banda: 'A', estado: 'DESEMBOLSADO', saldo: 600, pagado: 0, diasMora: 0 },
    { creditoId: '2', monto: 400, tasa: 24, plazoMeses: 6, banda: 'B', estado: 'DESEMBOLSADO', saldo: 400, pagado: 0, diasMora: 0 },
  ]);
  assert.deepEqual(exposicion.exposicion, [
    { nombre: 'A', cantidad: 60 },
    { nombre: 'B', cantidad: 40 },
    { nombre: 'C', cantidad: 0 },
    { nombre: 'D', cantidad: 0 },
  ]);

  const fondos: FondoCandidato[] = [
    {
      id: 1,
      nombre: 'Fondo Pequeño',
      activo: true,
      capitalComprometido: 10000,
      capitalColocado: 4000, // disponible 6000
      limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 }, // límite D = 500
      exposicionPorBanda: { A: 3000, B: 1000, C: 0, D: 0 },
    },
    {
      id: 2,
      nombre: 'Fondo Grande',
      activo: true,
      capitalComprometido: 50000,
      capitalColocado: 10000, // disponible 40000
      limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 }, // límite D = 2500
      exposicionPorBanda: { A: 6000, B: 2000, C: 0, D: 2000 },
    },
  ];

  // Para banda A con monto 1000 ambos cumplen; debe elegir Fondo Grande (mayor capital disponible)
  assert.equal(seleccionarFondoDisponible(fondos, 'A', 1000)?.id, 2);

  // Para banda D con monto 600, Fondo Grande superaría 2500 (2000+600=2600) y Fondo Pequeño tiene límite 500
  assert.equal(seleccionarFondoDisponible(fondos, 'D', 600), null);

  // Para banda D con monto 400, Fondo Grande (2000+400 <= 2500) sí cumple
  assert.equal(seleccionarFondoDisponible(fondos, 'D', 400)?.id, 2);
});
