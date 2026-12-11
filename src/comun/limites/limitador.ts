export interface ResultadoLimite {
  permitido: boolean;
  /** Segundos hasta que se reinicia la ventana (para la cabecera Retry-After). */
  reintentarEnSeg: number;
}

export interface OpcionesLimite {
  /**
   * Si Redis no responde, se deja pasar la petición (los límites son contra abuso y una caída de
   * Upstash no debe tumbar la API). Con `respaldoEnMemoria`, en ese caso se aplica este límite
   * en la memoria de la instancia (para el login, donde cada intento cuesta un hash scrypt).
   */
  respaldoEnMemoria?: number;
}

/** Límite de peticiones con ventana fija: como mucho `limite` por cada `ventanaSeg` segundos. */
export abstract class Limitador {
  abstract consumir(
    clave: string,
    limite: number,
    ventanaSeg: number,
    opciones?: OpcionesLimite,
  ): Promise<ResultadoLimite>;
}

/** Ventana fija en la memoria de este proceso: para local, tests y como respaldo. */
export class LimitadorMemoria extends Limitador {
  private readonly ventanas = new Map<
    string,
    { cuenta: number; venceEn: number }
  >();

  constructor(private readonly ahora: () => number = Date.now) {
    super();
  }

  async consumir(
    clave: string,
    limite: number,
    ventanaSeg: number,
  ): Promise<ResultadoLimite> {
    const ahora = this.ahora();
    this.limpiar(ahora);
    let ventana = this.ventanas.get(clave);
    if (!ventana || ventana.venceEn <= ahora) {
      ventana = { cuenta: 0, venceEn: ahora + ventanaSeg * 1000 };
      this.ventanas.set(clave, ventana);
    }
    ventana.cuenta++;
    return {
      permitido: ventana.cuenta <= limite,
      reintentarEnSeg: Math.max(1, Math.ceil((ventana.venceEn - ahora) / 1000)),
    };
  }

  /** Para que el mapa no crezca sin fin. */
  private limpiar(ahora: number): void {
    if (this.ventanas.size < 10_000) return;
    for (const [clave, ventana] of this.ventanas)
      if (ventana.venceEn <= ahora) this.ventanas.delete(clave);
  }
}
