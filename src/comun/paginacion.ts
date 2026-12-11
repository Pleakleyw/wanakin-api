import { z } from 'zod';

/** `?limite=1..100` (50 por defecto) y `?cursor=<id del último elemento de la página anterior>`. */
export const esquemaPaginacion = z.object({
  limite: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z
    .uuid('debe ser el siguienteCursor de la página anterior')
    .optional(),
});
export type Paginacion = z.infer<typeof esquemaPaginacion>;

export interface Pagina<T> {
  datos: T[];
  /** Pásalo como `cursor` para pedir la página siguiente; null si no hay más. */
  siguienteCursor: string | null;
}

/**
 * Argumentos de Prisma para una página: pide un elemento de más para saber si hay otra página.
 * Orden estable: más nuevos primero, y por id cuando dos se crearon en el mismo instante.
 */
export function argumentosPagina({ limite, cursor }: Paginacion) {
  return {
    take: limite + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ creadoEn: 'desc' as const }, { id: 'desc' as const }],
  };
}

export function armarPagina<T extends { id: string }, R>(
  filas: T[],
  limite: number,
  mapear: (fila: T) => R,
): Pagina<R> {
  const hayMas = filas.length > limite;
  const pagina = hayMas ? filas.slice(0, limite) : filas;
  return {
    datos: pagina.map(mapear),
    siguienteCursor: hayMas ? pagina[pagina.length - 1].id : null,
  };
}
