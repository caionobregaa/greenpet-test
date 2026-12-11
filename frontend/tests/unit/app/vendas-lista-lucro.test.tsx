import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import VendasPage from "@/app/(app)/vendas/page";

// specs/vendas/spec-v10.md — lucro estimado no Histórico de Vendas

const base = {
  clienteId: "c1", animalId: null, animal: null, taxaEntrega: 0, desconto: 0, obs: null, createdAt: "", itens: [], valorEmAberto: 0,
};

vi.mock("@/lib/hooks/use-vendas", () => ({
  useVendas: () => ({
    isLoading: false,
    data: {
      data: [
        { ...base, id: "v1", numero: 138, data: "2026-12-10", cliente: { nome: "Luisa" }, formaPag: "Cartão Crédito", taxaCartao: 4.84, total: 771.98, lucroEstimado: 83 },
        { ...base, id: "v2", numero: 139, data: "2026-12-10", cliente: { nome: "Bia" }, formaPag: "Pix", taxaCartao: 0, total: 50, lucroEstimado: -12.5 },
      ],
      meta: { page: 1, limit: 20, total: 2 },
    },
  }),
  useDeleteVenda: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const limpo = (t: string | null | undefined) => t?.replace(/\s+/g, " ").trim();

describe("Histórico de Vendas — lucro", () => {
  it("mostra o líquido e o lucro na venda com taxa, e só o lucro na venda sem taxa", () => {
    render(<VendasPage />);
    const comTaxa = screen.getByText("Luisa").closest("tr")!;
    expect(limpo(comTaxa.textContent)).toContain("liq. R$ 734,62lucro R$ 83,00");
    const semTaxa = screen.getByText("Bia").closest("tr")!;
    expect(semTaxa.textContent).not.toContain("liq.");
    const prejuizo = screen.getByText(/lucro -R\$\s?12,50/);
    expect(prejuizo.className).toContain("text-destructive");
  });
});
