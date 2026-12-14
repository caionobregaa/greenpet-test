/**
 * Campanha "Novidade" (specs/site/spec-v6.md): Acessório em destaque até 31/12/2026 23:59:59 de Manaus (UTC−4).
 */
export const NOVIDADE = {
  categoria: "Acessório",
  /** Primeiro instante em que a campanha já não vale: 01/01/2027 00:00 em Manaus. */
  fimExclusivo: new Date("2027-01-01T04:00:00Z"),
} as const;

/** Categoria em destaque agora, ou null fora da vigência. */
export function categoriaNovidade(agora: Date = new Date()): string | null {
  return agora.getTime() < NOVIDADE.fimExclusivo.getTime() ? NOVIDADE.categoria : null;
}
