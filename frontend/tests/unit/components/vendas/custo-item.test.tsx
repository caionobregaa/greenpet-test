import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const definirCustoItem = vi.fn();
vi.mock("@/lib/api/vendas", () => ({ apiVendas: { definirCustoItem: (...a: unknown[]) => definirCustoItem(...a) } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

import { CustoItem, lerCusto } from "@/components/vendas/custo-item";
import type { VendaItem } from "@/lib/types/venda";

// specs/vendas/spec-v8.md — custo do produto só neste pedido (tela)
const ITEM: VendaItem = {
  id: "i1", produtoId: "p1", nome: "Ração Golden 10kg", qtd: 2, valorUnitario: 150, desconto: 0, total: 300,
  custoUnitario: null, custoProduto: 100,
};

function montar(item: VendaItem = ITEM) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><CustoItem vendaId="v1" item={item} /></QueryClientProvider>);
  return userEvent.setup();
}

describe("Custo do item neste pedido", () => {
  beforeEach(() => definirCustoItem.mockReset().mockResolvedValue({}));

  it("lê valores em reais", () => {
    expect(lerCusto("12,50")).toBe(12.5);
    expect(lerCusto("R$ 1.234,56")).toBe(1234.56);
    expect(lerCusto("12.5")).toBe(12.5);
    expect(lerCusto("")).toBeNull();
    expect(lerCusto("abc")).toBeNull();
  });

  it("sem custo próprio mostra o custo do produto, sem a marca 'neste pedido'", () => {
    montar();
    expect(screen.getByText("R$ 100,00")).toBeInTheDocument();
    expect(screen.queryByText(/neste pedido/)).not.toBeInTheDocument();
  });

  it("com custo próprio mostra 'neste pedido' e o custo do produto riscado", () => {
    montar({ ...ITEM, custoUnitario: 130 });
    expect(screen.getByText("R$ 130,00")).toBeInTheDocument();
    expect(screen.getByText(/neste pedido/)).toBeInTheDocument();
    expect(screen.getByText("R$ 100,00").tagName).toBe("S");
  });

  it("o lápis abre a edição já com o custo atual e salva o novo valor só deste item", async () => {
    const user = montar();
    await user.click(screen.getByRole("button", { name: "Alterar custo de Ração Golden 10kg neste pedido" }));
    const campo = screen.getByLabelText("Custo neste pedido de Ração Golden 10kg");
    expect(campo).toHaveValue("100,00");
    await user.clear(campo);
    await user.type(campo, "130,50");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(definirCustoItem).toHaveBeenCalledWith("v1", "i1", 130.5);
    expect(screen.queryByLabelText("Custo neste pedido de Ração Golden 10kg")).not.toBeInTheDocument();
  });

  it("custo inválido não é enviado", async () => {
    const user = montar();
    await user.click(screen.getByRole("button", { name: /Alterar custo/ }));
    const campo = screen.getByLabelText(/Custo neste pedido de/);
    await user.clear(campo);
    await user.type(campo, "-5");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(definirCustoItem).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/custo válido/);
  });

  it("'Usar custo do produto' só aparece com custo próprio e envia null", async () => {
    const semProprio = montar();
    await semProprio.click(screen.getByRole("button", { name: /Alterar custo/ }));
    expect(screen.queryByRole("button", { name: "Usar custo do produto" })).not.toBeInTheDocument();
  });

  it("volta ao custo do produto", async () => {
    const user = montar({ ...ITEM, custoUnitario: 130 });
    await user.click(screen.getByRole("button", { name: /Alterar custo/ }));
    await user.click(screen.getByRole("button", { name: "Usar custo do produto" }));
    expect(definirCustoItem).toHaveBeenCalledWith("v1", "i1", null);
  });
});
