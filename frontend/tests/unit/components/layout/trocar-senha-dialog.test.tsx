import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders } from "axios";

const alterarSenha = vi.fn();
vi.mock("@/lib/api/auth", () => ({ apiAuth: { alterarSenha: (...a: unknown[]) => alterarSenha(...a) } }));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a) } }));

import { TrocarSenhaDialog, validarNovaSenha } from "@/components/layout/trocar-senha-dialog";

// specs/auth/spec-v2.md — trocar minha senha (tela)
const USER = { id: "u1", nome: "Caio", email: "caio@beezpet.com", papel: "admin" };

async function abrirEPreencher(atual: string, nova: string, confirmar: string) {
  const user = userEvent.setup();
  render(<TrocarSenhaDialog />);
  await user.click(screen.getByRole("button", { name: "Trocar senha" }));
  if (atual) await user.type(screen.getByLabelText("Senha atual"), atual);
  if (nova) await user.type(screen.getByLabelText("Nova senha"), nova);
  if (confirmar) await user.type(screen.getByLabelText("Confirmar nova senha"), confirmar);
  await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  return user;
}

describe("Trocar senha", () => {
  beforeEach(() => {
    alterarSenha.mockReset();
    toastSuccess.mockReset();
    localStorage.clear();
    localStorage.setItem("gp_access_token", "antigo");
    localStorage.setItem("gp_refresh_token", "refresh-antigo");
    localStorage.setItem("gp_user", JSON.stringify(USER));
  });

  it("confere a regra da senha antes de enviar", () => {
    expect(validarNovaSenha("", "senhaNova1", "senhaNova1")).toMatch(/Preencha/);
    expect(validarNovaSenha("a", "curta1", "curta1")).toMatch(/8 caracteres/);
    expect(validarNovaSenha("a", "somenteletras", "somenteletras")).toMatch(/letra|número/);
    expect(validarNovaSenha("a", "12345678", "12345678")).toMatch(/letra/);
    expect(validarNovaSenha("a", "senhaNova1", "senhaNova2")).toMatch(/confirmação/);
    expect(validarNovaSenha("a", "senhaNova1", "senhaNova1")).toBeNull();
  });

  it("não envia quando a confirmação é diferente e mostra o motivo", async () => {
    await abrirEPreencher("senhaAntiga1", "senhaNova123", "senhaNova999");
    expect(alterarSenha).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("A confirmação não é igual à nova senha.");
  });

  it("sucesso: fecha a janela, mostra o aviso e mantém o usuário logado com os tokens novos", async () => {
    alterarSenha.mockResolvedValue({ token: "novo", refreshToken: "refresh-novo", expiresIn: 28800 });
    await abrirEPreencher("senhaAntiga1", "senhaNova123", "senhaNova123");

    expect(alterarSenha).toHaveBeenCalledWith("senhaAntiga1", "senhaNova123");
    expect(toastSuccess).toHaveBeenCalledWith("Senha alterada. Os outros aparelhos foram desconectados.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem("gp_access_token")).toBe("novo");
    expect(localStorage.getItem("gp_refresh_token")).toBe("refresh-novo");
    expect(JSON.parse(localStorage.getItem("gp_user")!)).toEqual(USER);
  });

  it("erro do servidor aparece dentro da janela, sem fechar e sem deslogar", async () => {
    alterarSenha.mockRejectedValue(new AxiosError("400", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 400, statusText: "Bad Request", headers: {}, config: { headers: new AxiosHeaders() },
      data: { error: { code: "SENHA_ATUAL_INCORRETA", message: "A senha atual está incorreta" } },
    }));
    await abrirEPreencher("errada999", "senhaNova123", "senhaNova123");

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("A senha atual está incorreta");
    expect(localStorage.getItem("gp_access_token")).toBe("antigo");
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("os campos têm botão de mostrar e ocultar a senha", async () => {
    const user = userEvent.setup();
    render(<TrocarSenhaDialog />);
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));
    const campo = screen.getByLabelText("Nova senha");
    expect(campo).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Mostrar nova senha" }));
    expect(campo).toHaveAttribute("type", "text");
  });
});
