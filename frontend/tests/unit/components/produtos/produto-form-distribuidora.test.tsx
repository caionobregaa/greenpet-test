import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProdutoForm } from "@/components/produtos/produto-form";
import type { Produto } from "@/lib/types/produto";

// specs/produtos/spec-v12.md — a lista vem do cadastro de fornecedores, não do navegador
const FORNECEDORES = ["MARKET", "Zé Pet", "ZOOCENTER"];

const seletor = () =>
  screen.getByRole("option", { name: "Selecione a distribuidora..." }).closest("select") as HTMLSelectElement;

async function adicionar(nome: string) {
  const user = userEvent.setup();
  render(<ProdutoForm fornecedores={FORNECEDORES} onSubmit={vi.fn()} onCancel={vi.fn()} />);
  await user.click(screen.getByTitle("Nome da nova distribuidora"));
  await user.type(screen.getByPlaceholderText("Nome da nova distribuidora"), `${nome}{Enter}`);
  return seletor();
}

describe("ProdutoForm — distribuidora", () => {
  beforeEach(() => localStorage.clear());

  it("mostra os fornecedores recebidos e ignora os nomes antigos do navegador", () => {
    localStorage.setItem("beezpet:distribuidoras", JSON.stringify(["Só no navegador"]));
    render(<ProdutoForm fornecedores={FORNECEDORES} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect([...seletor().options].map((o) => o.text)).toEqual(["Selecione a distribuidora...", ...FORNECEDORES]);
  });

  it.each([["zoo center", "ZOOCENTER"], ["ZE-PET", "Zé Pet"]])("adicionar %s seleciona %s, sem opção repetida", async (digitado, nome) => {
    const select = await adicionar(digitado);
    expect(select.value).toBe(nome);
    expect(select.options).toHaveLength(FORNECEDORES.length + 1);
  });

  it("fornecedor realmente novo é selecionado, sem gravar no navegador", async () => {
    const select = await adicionar("Nova Dist");
    expect(select.value).toBe("Nova Dist");
    expect(localStorage.getItem("beezpet:distribuidoras")).toBeNull();
  });

  it("fornecedor inativo continua selecionado no produto que já o usa", () => {
    const produto = { id: "p1", nome: "Coleira", categoria: "Acessório", fornecedor: "Inativo", valorVenda: 10, valorCusto: 5 } as Produto;
    render(<ProdutoForm produto={produto} fornecedores={FORNECEDORES} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(seletor().value).toBe("Inativo");
  });
});
