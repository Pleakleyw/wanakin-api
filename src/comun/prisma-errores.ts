/** P2002: se rompió un índice único (alias, slug, chat ya vinculado...). */
export function esUnicoRepetido(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
