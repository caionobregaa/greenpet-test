import { describe, it, expect } from "vitest";
import { chaveFornecedor, normalizarDistribuidora } from "@/lib/utils/distribuidoras";

// specs/produtos/spec-v5.md — variações das distribuidoras oficiais

describe("distribuidoras", () => {
  it.each([
    ["zoo center", "ZOOCENTER"], ["Zoo Center", "ZOOCENTER"], ["Market/Prime", "MARKET"], ["Dunorte Ltda", "DUNORTE"],
    ["BASSO PACOTTE", "BASSO PANCOTTE"], ["Basso & Pancotte", "BASSO PANCOTTE"], ["Central Pec", "CENTRAL PEC"],
  ])("%s → %s", (entrada, oficial) => {
    expect(normalizarDistribuidora(entrada)).toBe(oficial);
  });

  it.each(["Amazon Prime", "Zoo Centr", "Outra"])("não altera nome fora das variações: %s", (nome) => {
    expect(normalizarDistribuidora(nome)).toBe(nome);
  });

  it("a chave é igual para nomes equivalentes (specs/fornecedores/rules.md)", () => {
    expect(chaveFornecedor(" Zé-Pet ")).toBe(chaveFornecedor("ZE PET"));
    expect(chaveFornecedor("Basso")).toBe(chaveFornecedor("BASSO PANCOTTE"));
    expect(chaveFornecedor("Amazon Prime")).not.toBe(chaveFornecedor("AMAZON"));
  });
});
