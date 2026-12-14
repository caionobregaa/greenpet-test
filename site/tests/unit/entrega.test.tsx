import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LojaShell } from "@/components/loja-shell";
import {
  agoraEmManaus,
  descreverEntrega,
  intervaloOutroDia,
  manhaIndisponivel,
  validarEntrega,
} from "@/lib/entrega";
import type { ProdutoCatalogo } from "@/lib/catalogo";

// specs/site/spec-v7.md — preferência de entrega no pedido
const MANHA = new Date("2026-12-14T10:00:00-04:00"); // segunda, 10h em Manaus
const TARDE = new Date("2026-12-14T13:00:00-04:00"); // segunda, 13h em Manaus
const p = (entregaDia: string, entregaPeriodo: string, entregaData = "") => ({ entregaDia, entregaPeriodo, entregaData });

describe("regras da entrega", () => {
  it("Hoje e Amanhã seguem Manaus, mesmo depois da meia-noite UTC", () => {
    // 22h de 14/12 em Manaus = 02h de 15/12 em UTC
    const noite = new Date("2026-12-15T02:00:00Z");
    expect(agoraEmManaus(noite)).toEqual({ data: "2026-12-14", hora: 22 });
    expect(descreverEntrega(p("Hoje", "Tarde"), noite)).toBe("Hoje, segunda 14/12, à tarde");
    expect(descreverEntrega(p("Amanhã", "Manhã"), noite)).toBe("Amanhã, terça 15/12, de manhã");
  });

  it("descreve Outro dia só com o dia da semana e a data", () => {
    expect(descreverEntrega(p("Outro dia", "Tarde", "2026-12-18"), MANHA)).toBe("sexta 18/12, à tarde");
  });

  it("Outro dia vai de depois de amanhã até 30 dias", () => {
    expect(intervaloOutroDia(MANHA)).toEqual({ min: "2026-12-16", max: "2027-01-13" });
    expect(validarEntrega(p("Outro dia", "Tarde", "2026-12-16"), MANHA)).toEqual({});
    expect(validarEntrega(p("Outro dia", "Tarde", "2027-01-13"), MANHA)).toEqual({});
    expect(validarEntrega(p("Outro dia", "Tarde", "2026-12-15"), MANHA).entregaData).toBe("Escolha uma data entre 16/12 e 13/01");
    expect(validarEntrega(p("Outro dia", "Tarde", "2027-01-14"), MANHA).entregaData).toBe("Escolha uma data entre 16/12 e 13/01");
    expect(validarEntrega(p("Outro dia", "Tarde"), MANHA).entregaData).toBe("Escolha a data");
  });

  it("dia e período são obrigatórios", () => {
    expect(validarEntrega(p("", ""), MANHA)).toEqual({ entregaDia: "Escolha o dia da entrega", entregaPeriodo: "Escolha o período" });
  });

  it("depois do meio-dia, Hoje + Manhã não vale", () => {
    expect(manhaIndisponivel("Hoje", new Date("2026-12-14T11:59:00-04:00"))).toBe(false);
    expect(manhaIndisponivel("Hoje", new Date("2026-12-14T12:00:00-04:00"))).toBe(true);
    expect(manhaIndisponivel("Amanhã", TARDE)).toBe(false);
    expect(validarEntrega(p("Hoje", "Manhã"), TARDE).entregaPeriodo).toBe("Escolha o período");
    expect(validarEntrega(p("Hoje", "Tarde"), TARDE)).toEqual({});
  });
});

describe("gaveta do pedido", () => {
  const PRODUTOS: ProdutoCatalogo[] = [
    { id: "r1", nome: "Ração X 15kg", categoria: "Ração", especie: "Cão", valorVenda: 100, imagemUrl: null },
  ];
  const abrirJanela = vi.fn();

  beforeEach(() => {
    localStorage.setItem("beezpet:carrinho", JSON.stringify({ r1: 1 }));
    vi.spyOn(window, "open").mockImplementation(abrirJanela);
    abrirJanela.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  async function abrir() {
    const user = userEvent.setup();
    render(<LojaShell produtos={PRODUTOS}><p>loja</p></LojaShell>);
    await user.click(screen.getByRole("button", { name: "Ver carrinho" }));
    await user.type(screen.getByLabelText("Nome do cliente"), "Fernanda");
    await user.type(screen.getByLabelText("Telefone"), "92999990000");
    await user.click(screen.getByLabelText("Gato"));
    await user.type(screen.getByLabelText("Endereço"), "Rua B, 10");
    await user.click(screen.getByLabelText("PIX"));
    return user;
  }

  it("Outro dia abre o calendário com o intervalo permitido e a data vai na mensagem", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: MANHA });
    const user = await abrir();
    expect(screen.queryByLabelText("Data da entrega")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Outro dia"));
    const data = screen.getByLabelText("Data da entrega");
    expect(data).toHaveAttribute("min", "2026-12-16");
    expect(data).toHaveAttribute("max", "2027-01-13");
    await user.click(screen.getByLabelText("Manhã"));

    await user.click(screen.getByRole("button", { name: /Enviar pedido/ }));
    expect(screen.getByText("Escolha a data")).toBeInTheDocument();
    expect(abrirJanela).not.toHaveBeenCalled();

    await user.type(data, "2026-12-18");
    await user.click(screen.getByRole("button", { name: /Enviar pedido/ }));
    const texto = new URL(abrirJanela.mock.calls[0][0]).searchParams.get("text")!;
    expect(texto).toContain("Pagamento: PIX\nEntrega: sexta 18/12, de manhã\n");
  });

  it("depois do meio-dia, escolher Hoje desmarca e bloqueia Manhã", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: TARDE });
    const user = await abrir();
    await user.click(screen.getByLabelText("Manhã"));
    expect(screen.getByLabelText("Manhã")).toBeChecked();

    await user.click(screen.getByLabelText("Hoje"));
    expect(screen.getByLabelText("Manhã")).not.toBeChecked();
    expect(screen.getByLabelText("Manhã")).toBeDisabled();
    expect(screen.getByText(/a entrega de hoje fica para a tarde/)).toBeInTheDocument();

    await user.click(screen.getByLabelText("Tarde"));
    await user.click(screen.getByRole("button", { name: /Enviar pedido/ }));
    const texto = new URL(abrirJanela.mock.calls[0][0]).searchParams.get("text")!;
    expect(texto).toContain("Entrega: Hoje, segunda 14/12, à tarde");
  });
});
