import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { CatalogoCliente } from "@/components/catalogo-cliente";
import { LojaShell } from "@/components/loja-shell";
import { agruparPorCategoria, type ProdutoCatalogo } from "@/lib/catalogo";
import { categoriaNovidade } from "@/lib/novidade";

// specs/site/spec-v6.md — Acessório como Novidade até 31/12/2026 23:59 de Manaus
let PRODUTOS: ProdutoCatalogo[] = [
  { id: "r1", nome: "Ração X", categoria: "Ração", especie: "Cão", valorVenda: 100, imagemUrl: null },
  { id: "h1", nome: "Shampoo", categoria: "Higiene", especie: null, valorVenda: 20, imagemUrl: null },
  { id: "a1", nome: "Coleira", categoria: "Acessório", especie: null, valorVenda: 30, imagemUrl: null },
  { id: "p1", nome: "Bifinho", categoria: "Petisco", especie: "Cão", valorVenda: 10, imagemUrl: null },
];

vi.mock("@/lib/api", () => ({ buscarProdutos: vi.fn(async () => PRODUTOS), backendUrl: () => "" }));

const { default: HomePage } = await import("@/app/page");

afterEach(() => vi.useRealTimers());

function titulosDaSelecao(container: HTMLElement) {
  return [...container.querySelectorAll("#produtos h3.titulo")].map((h) => h.textContent);
}

describe("vigência da Novidade", () => {
  it("vale até 31/12/2026 23:59:59 de Manaus e acaba em 01/01/2027 00:00", () => {
    expect(categoriaNovidade(new Date("2026-12-13T12:00:00-04:00"))).toBe("Acessório");
    expect(categoriaNovidade(new Date("2026-12-31T23:59:00-04:00"))).toBe("Acessório");
    expect(categoriaNovidade(new Date("2026-12-31T23:59:59.999-04:00"))).toBe("Acessório");
    expect(categoriaNovidade(new Date("2027-01-01T00:00:00-04:00"))).toBeNull();
    expect(categoriaNovidade(new Date("2027-03-01T10:00:00-04:00"))).toBeNull();
  });

  it("a categoria em destaque vai à frente; sem destaque, a ordem oficial", () => {
    expect(agruparPorCategoria(PRODUTOS, "Acessório").map((g) => g.categoria)).toEqual(["Acessório", "Ração", "Petisco", "Higiene"]);
    expect(agruparPorCategoria(PRODUTOS, null).map((g) => g.categoria)).toEqual(["Ração", "Petisco", "Acessório", "Higiene"]);
  });
});

describe("página inicial", () => {
  it("durante a vigência, Acessório é a primeira faixa de Nossa seleção, com a etiqueta Novidade", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T23:59:00-04:00") });
    const { container } = render(await HomePage());
    expect(titulosDaSelecao(container)).toEqual(["Acessório", "Ração", "Petisco", "Higiene"]);
    const secao = container.querySelector("#produtos")!;
    expect(within(secao as HTMLElement).getAllByText("Novidade")).toHaveLength(1);
    // A ordem das seções não muda: Como funciona antes de Nossa seleção.
    const ids = [...container.querySelectorAll("section[id]")].map((s) => s.id);
    expect(ids.indexOf("como-funciona")).toBeLessThan(ids.indexOf("produtos"));
  });

  it("depois do prazo, volta à ordem normal sem etiqueta", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T00:00:00-04:00") });
    const { container } = render(await HomePage());
    expect(titulosDaSelecao(container)).toEqual(["Ração", "Petisco", "Acessório", "Higiene"]);
    expect(screen.queryByText("Novidade")).not.toBeInTheDocument();
  });

  it("sem acessórios publicados, nenhuma etiqueta nem faixa vazia", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T12:00:00-04:00") });
    const original = PRODUTOS;
    PRODUTOS = original.filter((p) => p.categoria !== "Acessório");
    try {
      const { container } = render(await HomePage());
      expect(titulosDaSelecao(container)).toEqual(["Ração", "Petisco", "Higiene"]);
      expect(screen.queryByText("Novidade")).not.toBeInTheDocument();
    } finally {
      PRODUTOS = original;
    }
  });
});

describe("catálogo", () => {
  function renderCatalogo(novidade: string | null) {
    return render(
      <LojaShell produtos={PRODUTOS}>
        <CatalogoCliente produtos={PRODUTOS} novidade={novidade} />
      </LojaShell>,
    );
  }

  it("durante a vigência, Acessório é o primeiro filtro e a primeira seção, com selo Novidade", () => {
    renderCatalogo("Acessório");
    const filtros = screen.getAllByRole("button", { pressed: false }).map((b) => b.textContent);
    expect(filtros.slice(0, 2)).toEqual(["Acessório Novidade", "Ração"]);
    expect(screen.getByRole("button", { name: "Acessório Novidade" })).toBeInTheDocument();
    const secoes = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(secoes[0]).toBe("Acessório");
    expect(screen.getAllByText("Novidade")).toHaveLength(2);
  });

  it("fora da vigência, ordem normal e sem selo", () => {
    renderCatalogo(null);
    const secoes = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(secoes).toEqual(["Ração", "Petisco", "Acessório", "Higiene"]);
    expect(screen.queryByText("Novidade")).not.toBeInTheDocument();
  });
});
