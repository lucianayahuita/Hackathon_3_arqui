export interface RespuestaBuro {
  consultaExitosa: boolean;
  referencia: string;
}

type Transporte = (url: string, init: RequestInit) => Promise<Response>;

export class SoapClient {
  constructor(
    private readonly url: string,
    private readonly transporte: Transporte = fetch,
    private readonly timeoutMs = 3000,
  ) {}

  async consultar(documento: string): Promise<RespuestaBuro> {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Envelope><Body><ConsultarCredito><Documento>${escaparXml(documento)}</Documento></ConsultarCredito></Body></Envelope>`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const respuesta = await this.transporte(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: 'ConsultarCredito' },
        body: xml,
        signal: controller.signal,
      });
      if (!respuesta.ok) throw new Error(`BURO_HTTP_${respuesta.status}`);
      const cuerpo = await respuesta.text();
      const referencia = extraer(cuerpo, 'Referencia');
      if (!referencia) throw new Error('RESPUESTA_SOAP_INVALIDA');
      return { consultaExitosa: true, referencia };
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw new Error('TIMEOUT_BURO');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}

function escaparXml(valor: string) {
  return valor.replace(/[<>&'"]/g, (caracter) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[caracter]!);
}
function extraer(xml: string, etiqueta: string) {
  return xml.match(new RegExp(`<${etiqueta}>([^<]+)</${etiqueta}>`))?.[1] ?? '';
}
