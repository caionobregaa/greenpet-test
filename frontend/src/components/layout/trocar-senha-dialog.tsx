"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiAuth } from "@/lib/api/auth";
import { getStoredUser, setTokens } from "@/lib/utils/auth-storage";

// specs/auth/spec-v2.md — trocar minha senha. Mesma regra do backend: 8+ caracteres, letra e número.
export function validarNovaSenha(atual: string, nova: string, confirmar: string): string | null {
  if (!atual || !nova || !confirmar) return "Preencha os três campos.";
  if (nova.length < 8) return "A nova senha precisa ter no mínimo 8 caracteres.";
  if (!/[a-zA-Z]/.test(nova)) return "A nova senha precisa ter pelo menos 1 letra.";
  if (!/\d/.test(nova)) return "A nova senha precisa ter pelo menos 1 número.";
  if (nova !== confirmar) return "A confirmação não é igual à nova senha.";
  return null;
}

function CampoSenha({ id, label, valor, onChange, autoComplete }: {
  id: string; label: string; valor: string; onChange: (v: string) => void; autoComplete: string;
}) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visivel ? "text" : "password"}
          autoComplete={autoComplete}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          className="pr-9"
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-label={visivel ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
        >
          {visivel ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}

export function TrocarSenhaDialog() {
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  function mudarAberto(valor: boolean) {
    setAberto(valor);
    if (!valor) {
      setAtual(""); setNova(""); setConfirmar(""); setErro(null);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const problema = validarNovaSenha(atual, nova, confirmar);
    if (problema) { setErro(problema); return; }

    setSalvando(true);
    setErro(null);
    try {
      const tokens = await apiAuth.alterarSenha(atual, nova);
      const user = getStoredUser();
      if (user) setTokens(tokens.token, tokens.refreshToken, user);
      mudarAberto(false);
      toast.success("Senha alterada. Os outros aparelhos foram desconectados.");
    } catch (err) {
      const msg = isAxiosError(err) ? err.response?.data?.error?.message : undefined;
      setErro(msg ?? "Não foi possível alterar a senha. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setAberto(true)}
        className="text-muted-foreground/50 hover:text-foreground h-7 w-7 p-0"
        title="Trocar senha"
        aria-label="Trocar senha"
      >
        <KeyRound className="w-3.5 h-3.5" />
      </Button>

      <Dialog open={aberto} onOpenChange={mudarAberto}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Trocar senha</DialogTitle>
          </DialogHeader>
          <form onSubmit={salvar} noValidate className="space-y-3">
            <CampoSenha id="senha-atual" label="Senha atual" valor={atual} onChange={setAtual} autoComplete="current-password" />
            <CampoSenha id="nova-senha" label="Nova senha" valor={nova} onChange={setNova} autoComplete="new-password" />
            <CampoSenha id="confirmar-senha" label="Confirmar nova senha" valor={confirmar} onChange={setConfirmar} autoComplete="new-password" />
            <p className="text-[11px] text-muted-foreground">No mínimo 8 caracteres, com letra e número.</p>
            {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => mudarAberto(false)}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Salvar nova senha"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
