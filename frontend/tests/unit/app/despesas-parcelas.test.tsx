import { Suspense } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({
  list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), updateStatus: vi.fn(), delete: vi.fn(), importarEstoque: vi.fn(),
}));
vi.mock("@/lib/api/compras", () => ({ apiCompras: api }));
vi.mock("@/lib/api/fornecedores", () => ({ apiFornecedores: { list: vi.fn().mockResolvedValue([]) } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import DespesasPage from "@/app/(app)/compras/page";
import CompraDetailPage from "@/app/(app)/compras/[id]/page";
import { ParcelamentoField } from "@/components/compras/parcelamento-field";
import { calcularParcelas, formatDataCompra } from "@/lib/utils/parcelas";
import type { Compra } from "@/lib/types/compra";

// specs/compras/spec-v4.md — parcelamento no cartão de crédito (telas)

const limpo = (texto: string | null | undefined) => texto?.replace(/\s+/g, " ").trim();

function compra(extra: Partial<Compra> = {}): Compra {
  return {
    id: "c1", dataPedido: "2026-12-01T00:00:00.000Z", dataRecebimento: null, fornecedor: "Loja", categoria: "Marketing",
    descricaoSimples: null, formaPag: "Cartão Crédito", parcelas: 3, status: "pendente", total: 100, obs: null,
    createdAt: "", updatedAt: "", itens: [],
    listaParcelas: [
      { numero: 1, data: "2026-12-01", valor: 33.34 },
      { numero: 2, data: "2027-01-01", valor: 33.33 },
      { numero: 3, data: "2027-02-01", valor: 33.33 },
    ],
    ...extra,
  };
}

function montar(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  render(<QueryClientProvider client={qc}><Suspense fallback="...">{ui}</Suspense></QueryClientProvider>);
  return userEvent.setup();
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.list.mockResolvedValue({
    data: [
      compra({ parcela: { numero: 2, data: "2027-01-01", valor: 33.33 } }),
      compra({ id: "c2", fornecedor: "À vista", formaPag: "Pix", parcelas: 1, total: 50, parcela: { numero: 1, data: "2027-01-01", valor: 50 } }),
    ],
    meta: { page: 1, limit: 20, total: 2, totalValor: 83.33 },
  });
  api.get.mockResolvedValue(compra());
  api.update.mockImplementation(async (_id, input) => compra(input));
  api.delete.mockResolvedValue(undefined);
});

describe("contas e datas", () => {
  it("a prévia faz a mesma conta do servidor", () => {
    expect(calcularParcelas(100, "2026-12-10", 3)).toEqual([
      { numero: 1, data: "2026-12-10", valor: 33.34 },
      { numero: 2, data: "2027-01-10", valor: 33.33 },
      { numero: 3, data: "2027-02-10", valor: 33.33 },
    ]);
    expect(calcularParcelas(100, "2027-01-31", 4).map((p) => p.data)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("o dia 1º continua dia 1º em qualquer fuso", () => {
    expect(formatDataCompra("2026-12-01T00:00:00.000Z")).toBe("01/12/2026");
    expect(formatDataCompra(null)).toBe("—");
  });
});

describe("ParcelamentoField", () => {
  const campo = (extra = {}) => (
    <ParcelamentoField id="p" formaPag="Cartão Crédito" parcelas={3} onChange={vi.fn()} total={100} data="2026-12-10" {...extra} />
  );

  it("só aparece no cartão de crédito, de 1x a 24x", () => {
    const { rerender } = render(campo({ formaPag: "Pix" }));
    expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();
    rerender(campo());
    const opcoes = [...(screen.getByLabelText("Parcelas") as HTMLSelectElement).options].map((o) => o.text);
    expect([opcoes.length, opcoes[0], opcoes[23]]).toEqual([24, "1x", "24x"]);
  });

  it("mostra cada mês a partir do mês da compra, e nada em 1x", () => {
    const { rerender } = render(campo());
    const previa = within(screen.getByRole("list", { name: "Prévia das parcelas" })).getAllByRole("listitem");
    expect(previa.map((li) => limpo(li.textContent))).toEqual([
      "1ª · Dezembro de 2026R$ 33,34", "2ª · Janeiro de 2027R$ 33,33", "3ª · Fevereiro de 2027R$ 33,33",
    ]);
    rerender(campo({ parcelas: 1 }));
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    rerender(campo({ total: 0 }));
    expect(screen.getByText(/Informe a data e o valor/)).toBeInTheDocument();
  });
});

describe("Lista de despesas", () => {
  it("mostra a data e o valor da parcela, a marca e o total da compra; 1x fica como antes", async () => {
    montar(<DespesasPage />);
    const parcelada = (await screen.findAllByText("Loja"))[0].closest("tr")!;
    expect(limpo(parcelada.textContent)).toContain("01/01/2027");
    expect(limpo(parcelada.textContent)).toContain("R$ 33,33Parcela 2/3Total R$ 100,00");
    const avista = screen.getAllByText("À vista")[0].closest("tr")!;
    expect(limpo(avista.textContent)).toContain("R$ 50,00");
    expect(avista.textContent).not.toContain("Parcela");
    expect(screen.getByText(/2 lançamentos/)).toBeInTheDocument();
  });

  it("no celular, categoria, status e fornecedor ficam embaixo da data (specs/compras/spec-v5.md)", async () => {
    montar(<DespesasPage />);
    const linha = (await screen.findAllByText("Loja"))[0].closest("tr")!;
    const data = linha.querySelector("td")!;
    expect(data.textContent).toContain("01/01/2027");
    const bloco = data.querySelector(".sm\\:hidden")!;
    expect(limpo(bloco.textContent)).toBe("MarketingPendenteLoja");
    expect(within(linha).getByRole("link", { name: "Ver despesa" })).toHaveAttribute("href", "/compras/c1");
  });

  it("excluir avisa sobre todas as parcelas e apaga a despesa certa", async () => {
    const user = montar(<DespesasPage />);
    const linha = (await screen.findAllByText("Loja"))[0].closest("tr")!;
    await user.click(within(linha).getByRole("button", { name: "Excluir despesa" }));
    expect(screen.getByText(/Todas as 3 parcelas, de todos os meses/)).toBeInTheDocument();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("c1"));
  });
});

describe("Editar Despesa", () => {
  const abrir = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(within((await screen.findAllByText("Loja"))[0].closest("tr")!).getByRole("button", { name: "Editar despesa" }));
    return screen.findByLabelText("Valor Total (R$) *");
  };

  it("abre com o valor e as parcelas gravados, e envia os dois", async () => {
    const user = montar(<DespesasPage />);
    expect(await abrir(user)).toHaveValue(100);
    expect(screen.getByLabelText("Parcelas")).toHaveValue("3");
    await user.selectOptions(screen.getByLabelText("Parcelas"), "2");
    expect(screen.getAllByText(/ª · /)).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Salvar Alterações" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith("c1", expect.objectContaining({ parcelas: 2, totalManual: 100, itens: [] })));
  });

  it("ao reabrir depois de salvar, mostra os dados novos, não os guardados no navegador", async () => {
    const user = montar(<DespesasPage />);
    fireEvent.change(await abrir(user), { target: { value: "80" } });
    api.get.mockResolvedValue(compra({ total: 80, parcelas: 2 }));
    await user.click(screen.getByRole("button", { name: "Salvar Alterações" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await abrir(user)).toHaveValue(80);
    expect(screen.getByLabelText("Parcelas")).toHaveValue("2");
  });

  it("fora do cartão não mostra parcelas e envia 1x", async () => {
    api.get.mockResolvedValue(compra({ formaPag: "Pix", parcelas: 1 }));
    const user = montar(<DespesasPage />);
    await abrir(user);
    expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salvar Alterações" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith("c1", expect.objectContaining({ parcelas: 1 })));
  });
});

describe("Detalhe da despesa", () => {
  it("mostra a data certa, o pagamento em 3x e todas as parcelas", async () => {
    await act(async () => { montar(<CompraDetailPage params={Promise.resolve({ id: "c1" })} />); });
    expect(await screen.findByText("Cartão Crédito em 3x")).toBeInTheDocument();
    expect(screen.getAllByText("01/12/2026").length).toBeGreaterThan(0);
    const secao = screen.getByRole("heading", { name: "Parcelas" }).closest("section")!;
    expect(limpo(secao.textContent)).toContain("Total da compra: R$ 100,00");
    expect(within(secao).getAllByRole("listitem").map((li) => limpo(li.textContent))).toEqual([
      "1/3 · 01/12/2026R$ 33,34", "2/3 · 01/01/2027R$ 33,33", "3/3 · 01/02/2027R$ 33,33",
    ]);
  });

  it("em 1x não mostra a lista de parcelas", async () => {
    api.get.mockResolvedValue(compra({ parcelas: 1 }));
    await act(async () => { montar(<CompraDetailPage params={Promise.resolve({ id: "c1" })} />); });
    expect(await screen.findByText("Cartão Crédito")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Parcelas" })).not.toBeInTheDocument();
  });
});
