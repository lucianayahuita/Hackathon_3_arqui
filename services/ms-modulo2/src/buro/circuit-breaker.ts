export type EstadoCircuito = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitBreaker {
  private estadoActual: EstadoCircuito = 'CLOSED';
  private fallosActuales = 0;
  private abiertoHasta = 0;
  private pruebaEnCurso = false;

  constructor(
    private readonly maxFallos = 3,
    private readonly pausaMs = 15_000,
    private readonly ahora: () => number = Date.now,
  ) {}

  async ejecutar<T>(operacion: () => Promise<T>): Promise<T> {
    this.actualizarEstado();
    if (this.estadoActual === 'OPEN') throw new Error('CIRCUITO_ABIERTO');
    if (this.estadoActual === 'HALF_OPEN') {
      if (this.pruebaEnCurso) throw new Error('CIRCUITO_ABIERTO');
      this.pruebaEnCurso = true;
    }
    try {
      const resultado = await operacion();
      this.registrarExito();
      return resultado;
    } catch (error) {
      this.registrarFallo();
      throw error;
    } finally {
      this.pruebaEnCurso = false;
    }
  }

  estado() {
    this.actualizarEstado();
    return {
      estado: this.estadoActual,
      fallos: this.fallosActuales,
      proximoIntento: this.estadoActual === 'OPEN' ? new Date(this.abiertoHasta).toISOString() : null,
    };
  }

  private actualizarEstado() {
    if (this.estadoActual === 'OPEN' && this.ahora() >= this.abiertoHasta) this.estadoActual = 'HALF_OPEN';
  }
  private registrarExito() {
    this.estadoActual = 'CLOSED';
    this.fallosActuales = 0;
    this.abiertoHasta = 0;
  }
  private registrarFallo() {
    this.fallosActuales += 1;
    if (this.estadoActual === 'HALF_OPEN' || this.fallosActuales >= this.maxFallos) {
      this.estadoActual = 'OPEN';
      this.abiertoHasta = this.ahora() + this.pausaMs;
    }
  }
}
