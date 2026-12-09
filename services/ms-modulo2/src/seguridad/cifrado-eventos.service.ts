import { Injectable } from '@nestjs/common';
import { CifradoService } from './cifrado.service';

/** Clave de transporte compartida; no cambia la clave de almacenamiento de M2. */
@Injectable()
export class CifradoEventosService extends CifradoService {
  constructor() {
    super(process.env.EVENT_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY);
  }
}
