export class RateLimiter {
  private tokens: number;
  private ultimaRecarga: number;

  constructor(
    private readonly capacidad = 10,
    private readonly porSegundo = 10,
    private readonly ahora: () => number = Date.now,
  ) {
    this.tokens = capacidad;
    this.ultimaRecarga = ahora();
  }

  consumir() {
    this.recargar();
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }

  disponibles() {
    this.recargar();
    return Math.floor(this.tokens);
  }

  private recargar() {
    const actual = this.ahora();
    const transcurrido = Math.max(0, actual - this.ultimaRecarga);
    this.tokens = Math.min(this.capacidad, this.tokens + transcurrido * this.porSegundo / 1000);
    this.ultimaRecarga = actual;
  }
}
