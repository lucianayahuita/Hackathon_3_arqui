import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';

@Injectable()
export class SimuladorBuroService {
  private caido = false;
  private latenciaMs = 8000;

  configurar(caido: boolean, latenciaMs: number) {
    this.caido = caido;
    this.latenciaMs = latenciaMs;
    return this.estado();
  }

  estado() { return { caido: this.caido, latenciaMs: this.latenciaMs }; }

  async responder() {
    await new Promise((resolve) => setTimeout(resolve, this.latenciaMs));
    if (this.caido) throw new Error('BURO_NO_DISPONIBLE');
    const referencia = randomUUID();
    return `<?xml version="1.0" encoding="UTF-8"?><Envelope><Body><ConsultarCreditoResponse><ConsultaExitosa>true</ConsultaExitosa><Referencia>${referencia}</Referencia></ConsultarCreditoResponse></Body></Envelope>`;
  }
}
