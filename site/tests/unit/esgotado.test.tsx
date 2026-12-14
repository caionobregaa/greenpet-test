import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { CatalogoCliente } from "@/components/catalogo-cliente";
import { LojaShell } from "@/components/loja-shell";
import { ProdutoCard } from "@/components/produto-card";
import { agruparPorCategoria, montarVitrine, type ProdutoCatalogo } from "@/lib/catalogo";
import { conciliarCarrinho } from "@/lib/carrinho";

// specs/catalogo/spec-v3.md — Acessório esgotado
function produto(p: Partial<ProdutoCatalogo> & { id: string }): ProdutoCatalogo {
  return { nome: `Produto ${p.id}`, categoria: "Acessório", especie: null, valorVenda: 30, imagemUrl: null, ...p };
}

const ESGOTADO = produto({ id: "e1", nome: "Coleira Rosa", esgotado: true });
const DISPONIVEL = produto({ id: "d1", nome: "Guia Azul" });

let PRODUTOS: ProdutoCatalogo[] = [ESGOTADO, DISPONIVEL];
vi.mock("@/lib/api", () => ({ buscarProdutos: vi.fn(async () => PRODUTOS), backendUrl: () => "" }));
const { default: HomePage } = await import("@/app/page");

beforeEach(() => localStorage.clear());

describe("cartão esgotado", () => {
  it("aparece cinza, com ESGOTADO no meio e sem como adicionar", () => {
    render(<LojaShell produtos={[ESGOTADO]}><ProdutoCard produto={ESGOTADO} /></LojaShell>);
    const cartao = screen.getByRole("article", { name: "Coleira Rosa (esgotado)" });
    expect(cartao.className).toContain("bg-neutral-100");
    expect(cartao.querySelector(".grayscale")).not.toBeNull();
    expect(screen.getAllByText("Esgotado")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Coleira Rosa esgotado" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Adicionar Coleira Rosa" })).not.toBeInTheDocument();
    expect(screen.getByText("R$ 30,00")).toBeInTheDocument();
  });

  it("produto disponível segue com o botão Adicionar", () => {
    render(<LojaShell produtos={[DISPONIVEL]}><ProdutoCard produto={DISPONIVEL} /></LojaShell>);
    expect(screen.getByRole("button", { name: "Adicionar Guia Azul" })).toBeEnabled();
    expect(screen.queryByText("Esgotado")).not.toBeInTheDocument();
  });
});

describe("carrinho", () => {
  it("item que esgotou sai do carrinho", () => {
    expect(conciliarCarrinho({ e1: 2, d1: 1 }, [ESGOTADO, DISPONIVEL])).toEqual({ itens: { d1: 1 }, removidos: 1 });
  });

  it("mostra o aviso ao abrir o site com item esgotado no carrinho", () => {
    localStorage.setItem("beezpet:carrinho", JSON.stringify({ e1: 1 }));
    render(<LojaShell produtos={[ESGOTADO, DISPONIVEL]}><p>loja</p></LojaShell>);
    expect(screen.getByRole("status")).toHaveTextContent("Um item saiu do catálogo");
  });
});

describe("ordem", () => {
  it("no catálogo, esgotados ficam no fim da categoria", () => {
    const lista = [ESGOTADO, produto({ id: "e2", esgotado: true }), DISPONIVEL, produto({ id: "d2" })];
    expect(agruparPorCategoria(lista)[0].produtos.map((p) => p.id)).toEqual(["d1", "d2", "e1", "e2"]);
    render(<LojaShell produtos={lista}><CatalogoCliente produtos={lista} /></LojaShell>);
    const nomes = screen.getAllByRole("article").map((a) => a.querySelector("h3")!.textContent);
    expect(nomes).toEqual(["Guia Azul", "Produto d2", "Coleira Rosa", "Produto e2"]);
  });

  it("na vitrine, esgotados só completam a faixa quando faltam disponíveis", () => {
    const disponiveis = Array.from({ length: 8 }, (_, i) => produto({ id: `d${i}`, marca: `M${i}`, valorVenda: 10 + i }));
    const esgotados = Array.from({ length: 3 }, (_, i) => produto({ id: `e${i}`, esgotado: true }));
    const [cheia] = montarVitrine([...esgotados, ...disponiveis], () => 0.3);
    expect(cheia.produtos).toHaveLength(7);
    expect(cheia.produtos.some((p) => p.esgotado)).toBe(false);

    const [completada] = montarVitrine([...esgotados, ...disponiveis.slice(0, 5)], () => 0.3);
    expect(completada.produtos).toHaveLength(7);
    expect(completada.produtos.slice(0, 5).every((p) => !p.esgotado)).toBe(true);
    expect(completada.produtos.slice(5).every((p) => p.esgotado)).toBe(true);
  });

  it("Promoções da página inicial não mostra esgotados", async () => {
    PRODUTOS = [
      { ...ESGOTADO, valorVenda: 20, valorOriginal: 30 },
      { ...DISPONIVEL, valorVenda: 25, valorOriginal: 30 },
    ];
    const { container } = render(await HomePage());
    const promocoes = container.querySelector("#promocoes")!;
    expect(promocoes.textContent).toContain("Guia Azul");
    expect(promocoes.textContent).not.toContain("Coleira Rosa");
  });
});
