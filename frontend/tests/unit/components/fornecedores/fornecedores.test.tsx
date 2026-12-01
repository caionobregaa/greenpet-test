import { useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api/fornecedores", () => ({ apiFornecedores: api }));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import FornecedoresPage from "@/app/(app)/fornecedores/page";
import { FornecedorDetalheView } from "@/components/fornecedores/fornecedor-detalhe";
import { FornecedorCombobox } from "@/components/fornecedores/fornecedor-combobox";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { filtrarFornecedores, formatCep, formatCnpj, formatTelefoneFornecedor } from "@/lib/utils/fornecedores";
import type { Fornecedor, FornecedorDetalhe } from "@/lib/types/fornecedor";

// specs/fornecedores/spec-v1.md e specs/compras/spec-v3.md

function fornecedor(extra: Partial<Fornecedor> = {}): Fornecedor {
  return {
    id: "f1", nome: "Zé Pet", razaoSocial: null, cnpj: null, contato: null, telefone: null, email: null, site: null,
    cep: null, endereco: null, bairro: null, cidade: null, uf: null, obs: null, ativo: true, oficial: false,
    resumo: { totalComprado: 0, qtdDespesas: 0, ultimaCompra: null, qtdProdutos: 0 },
    ...extra,
  };
}
const BASSO = fornecedor({ id: "f2", nome: "BASSO PANCOTTE", razaoSocial: "Comércio de Ração Ltda", cnpj: "12ABC34501DE35", oficial: true });
const INATIVO = fornecedor({ id: "f3", nome: "Casa Antiga", ativo: false });
const detalhe = (extra: Partial<FornecedorDetalhe> = {}): FornecedorDetalhe => ({ ...fornecedor(), produtos: [], despesas: [], ...extra });
const erroApi = (code: string, message: string) => ({ response: { data: { error: { code, message } } } });

function montar(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  return userEvent.setup();
}

beforeEach(() => {
  vi.clearAllMocks();
  api.list.mockResolvedValue([BASSO, fornecedor(), INATIVO]);
  api.get.mockResolvedValue(detalhe());
  api.create.mockResolvedValue(detalhe());
  api.update.mockResolvedValue(detalhe());
  api.delete.mockResolvedValue(undefined);
});

describe("formatação e busca", () => {
  it("formata CNPJ, CEP e telefone enquanto digita", () => {
    expect(["1", "123", "12abc34501de35", "11222333000181999"].map(formatCnpj)).toEqual(["1", "12.3", "12.ABC.345/01DE-35", "11.222.333/0001-81"]);
    expect(["690", "69000000"].map(formatCep)).toEqual(["690", "69000-000"]);
    expect(["92", "9232", "9232345678", "92991234567"].map(formatTelefoneFornecedor)).toEqual(["92", "(92) 32", "(92) 3234-5678", "(92) 99123-4567"]);
  });

  it.each(["basso", "COMERCIO DE RACAO", "12.ABC.345", "12abc34501de35"])("a busca da despesa encontra por %s", (b) => {
    expect(filtrarFornecedores([BASSO, fornecedor()], b)).toEqual([BASSO]);
  });
});

describe("FornecedorCombobox", () => {
  const enviar = vi.fn();
  const fecharJanela = vi.fn();

  function Despesa({ inicial = "" }: { inicial?: string }) {
    const [valor, setValor] = useState(inicial);
    return (
      <Dialog open onOpenChange={fecharJanela}>
        <DialogContent>
          <DialogTitle>Nova Despesa</DialogTitle>
          <form onSubmit={(e) => { e.preventDefault(); enviar(valor); }}>
            <button type="button">Antes</button>
            <label htmlFor="fornecedor">Fornecedor</label>
            <FornecedorCombobox id="fornecedor" value={valor} onChange={setValor} />
            <button type="submit">Salvar</button>
          </form>
        </DialogContent>
      </Dialog>
    );
  }
  const campo = () => screen.getByRole("combobox", { name: "Fornecedor" });
  const opcoes = () => screen.queryAllByRole("option").map((o) => o.textContent);

  it("mostra só os ativos, filtra sem diferenciar acento e escolhe com o mouse", async () => {
    const user = montar(<Despesa />);
    await user.click(campo());
    await waitFor(() => expect(opcoes()).toEqual(["BASSO PANCOTTE12.ABC.345/01DE-35", "Zé Pet"]));
    await user.type(campo(), "ze p");
    expect(opcoes()).toEqual(["Zé Pet"]);
    await user.click(screen.getByRole("option", { name: "Zé Pet" }));
    expect(campo()).toHaveValue("Zé Pet");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("escolhe com o teclado sem enviar a despesa; depois, Enter envia", async () => {
    const user = montar(<Despesa />);
    await user.click(campo());
    await waitFor(() => expect(opcoes()).toHaveLength(2));
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("option", { name: "Zé Pet" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}{ArrowUp}{Enter}");
    expect(campo()).toHaveValue("Zé Pet");
    expect(enviar).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(enviar).toHaveBeenCalledWith("Zé Pet");
  });

  it("Esc fecha só a lista; o segundo Esc fecha a janela", async () => {
    const user = montar(<Despesa />);
    await user.click(campo());
    await waitFor(() => expect(opcoes()).toHaveLength(2));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(fecharJanela).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(fecharJanela).toHaveBeenCalledTimes(1);
  });

  it("depois do Esc, a seta reabre com o filtro e marca a primeira opção", async () => {
    const user = montar(<Despesa />);
    await user.type(campo(), "bas");
    await waitFor(() => expect(opcoes()).toHaveLength(1));
    await user.keyboard("{Escape}{ArrowDown}");
    expect(opcoes()).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(campo()).toHaveValue("BASSO PANCOTTE");
    expect(enviar).not.toHaveBeenCalled();
  });

  it("aceita um nome novo e avisa que ele será cadastrado", async () => {
    const user = montar(<Despesa />);
    await user.type(campo(), "Loja Nova");
    expect(await screen.findByText(/será cadastrado como novo ao salvar/)).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(enviar).toHaveBeenCalledWith("Loja Nova");
  });

  it("nome de fornecedor inativo não é anunciado como novo", async () => {
    const user = montar(<Despesa />);
    await user.type(campo(), "casa antiga");
    expect(await screen.findByText(/está inativo/)).toBeInTheDocument();
  });

  it("se a lista não carregar, continua aceitando digitação", async () => {
    api.list.mockRejectedValue(new Error("rede"));
    const user = montar(<Despesa />);
    await user.type(campo(), "Loja Nova");
    expect(await screen.findByText(/Não foi possível carregar a lista/)).toBeInTheDocument();
    expect(campo()).toHaveValue("Loja Nova");
  });

  it("ao editar, abre com o nome gravado (mesmo inativo) e mostra todos até digitar", async () => {
    const user = montar(<Despesa inicial="Casa Antiga" />);
    expect(campo()).toHaveValue("Casa Antiga");
    await user.click(campo());
    await waitFor(() => expect(opcoes()).toHaveLength(2));
  });
});

describe("FornecedoresPage", () => {
  it("lista os dados e marca quem está sem CNPJ", async () => {
    api.list.mockResolvedValue([
      { ...BASSO, contato: "João", telefone: "9232345678", resumo: { totalComprado: 3200, qtdDespesas: 4, ultimaCompra: "2026-11-20", qtdProdutos: 12 } },
      INATIVO,
    ]);
    montar(<FornecedoresPage />);
    const linha = (await screen.findByRole("link", { name: "BASSO PANCOTTE" })).closest("tr")!;
    for (const texto of ["12.ABC.345/01DE-35", "João", "20/11/2026", "12"]) expect(within(linha).getByText(texto)).toBeInTheDocument();
    expect(within(linha).getByText(/3\.200,00/)).toBeInTheDocument();
    expect(within(linha).getByRole("link", { name: "Ver BASSO PANCOTTE" })).toHaveAttribute("href", "/fornecedores/f2");
    expect(screen.getAllByText("Completar dados")).toHaveLength(1);
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("busca e filtra por situação no servidor", async () => {
    const user = montar(<FornecedoresPage />);
    expect(api.list).toHaveBeenLastCalledWith({ busca: undefined, situacao: "ativos" });
    await user.click(screen.getByRole("button", { name: "Inativos" }));
    await user.type(screen.getByPlaceholderText(/CNPJ ou contato/), "joao");
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith({ busca: "joao", situacao: "inativos" }));
  });

  it("cadastra formatando os campos; nome vazio não é enviado", async () => {
    const user = montar(<FornecedoresPage />);
    await user.click(screen.getByRole("button", { name: "Novo fornecedor" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Informe o nome");
    expect(api.create).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Nome *"), "Loja Nova");
    await user.type(screen.getByLabelText("CNPJ"), "12abc34501de35");
    await user.type(screen.getByLabelText("UF"), "am");
    expect(screen.getByLabelText("CNPJ")).toHaveValue("12.ABC.345/01DE-35");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ nome: "Loja Nova", cnpj: "12.ABC.345/01DE-35", uf: "AM", obs: "" }));
  });

  it("erro do servidor aparece na janela sem perder o que foi digitado", async () => {
    api.create.mockRejectedValue(erroApi("CNPJ_DUPLICADO", "Já existe um fornecedor com este CNPJ"));
    const user = montar(<FornecedoresPage />);
    await user.click(screen.getByRole("button", { name: "Novo fornecedor" }));
    await user.type(screen.getByLabelText("Nome *"), "Loja Nova");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe um fornecedor com este CNPJ");
    expect(screen.getByLabelText("Nome *")).toHaveValue("Loja Nova");
  });

  it("na oficial o nome fica bloqueado e os outros campos são editáveis", async () => {
    const user = montar(<FornecedoresPage />);
    await user.click(await screen.findByRole("button", { name: "Editar BASSO PANCOTTE" }));
    expect(screen.getByLabelText("Nome *")).toBeDisabled();
    expect(screen.getByText(/juntar as variações/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Contato ou vendedor"), "João");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith("f2", expect.objectContaining({ nome: "BASSO PANCOTTE", contato: "João" })));
  });
});

describe("Detalhe do fornecedor", () => {
  it("mostra dados, resumo, produtos e despesas com link, sem mudar o dia pelo fuso", async () => {
    api.get.mockResolvedValue(detalhe({
      cnpj: "11222333000181", endereco: "Rua A, 10", cidade: "Manaus", uf: "AM", cep: "69000000", site: "https://zepet.com.br/",
      resumo: { totalComprado: 30.3, qtdDespesas: 2, ultimaCompra: "2026-11-20", qtdProdutos: 1 },
      produtos: [{ id: "p1", nome: "Ração A", sku: "RAC-0001", categoria: "Ração" }],
      despesas: [{ id: "d1", dataPedido: "2026-10-01T00:00:00.000Z", status: "recebido", total: 10.1 }],
    }));
    montar(<FornecedorDetalheView id="f1" />);
    expect(await screen.findByRole("heading", { name: "Zé Pet" })).toBeInTheDocument();
    for (const texto of ["11.222.333/0001-81", "Rua A, 10, Manaus/AM, CEP 69000-000", "20/11/2026", "Ração A"]) {
      expect(screen.getByText(texto)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "https://zepet.com.br/" })).toHaveAttribute("rel", "noopener noreferrer");
    const despesa = screen.getByRole("link", { name: /01\/10\/2026/ });
    expect(despesa).toHaveAttribute("href", "/compras/d1");
    expect(screen.queryByText("Completar dados")).not.toBeInTheDocument();
  });

  it("inativa e reativa", async () => {
    const user = montar(<FornecedorDetalheView id="f1" />);
    api.get.mockResolvedValue(detalhe({ ativo: false }));
    await user.click(await screen.findByRole("button", { name: "Inativar" }));
    expect(api.update).toHaveBeenCalledWith("f1", { ativo: false });
    await user.click(await screen.findByRole("button", { name: "Reativar" }));
    expect(api.update).toHaveBeenLastCalledWith("f1", { ativo: true });
  });

  it("exclui depois de confirmar, volta para a lista e não busca o excluído de novo", async () => {
    const user = montar(<FornecedorDetalheView id="f1" />);
    await user.click(await screen.findByRole("button", { name: "Excluir" }));
    expect(api.delete).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/fornecedores"));
    expect(api.delete).toHaveBeenCalledWith("f1");
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it("com vínculo, explica o motivo e oferece inativar", async () => {
    api.delete.mockRejectedValue(erroApi("FORNECEDOR_EM_USO", "Este fornecedor tem produtos ou despesas."));
    const user = montar(<FornecedorDetalheView id="f1" />);
    await user.click(await screen.findByRole("button", { name: "Excluir" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText(/Este fornecedor tem produtos ou despesas/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    const aviso = screen.getByText("Não é possível excluir").closest("[role=alertdialog]") as HTMLElement;
    await user.click(within(aviso).getByRole("button", { name: "Inativar" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith("f1", { ativo: false }));
  });

  it("fornecedor inexistente mostra o aviso e o caminho de volta", async () => {
    api.get.mockRejectedValue(erroApi("NOT_FOUND", "x"));
    montar(<FornecedorDetalheView id="x" />);
    expect(await screen.findByText("Fornecedor não encontrado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Voltar/ })).toHaveAttribute("href", "/fornecedores");
  });
});
