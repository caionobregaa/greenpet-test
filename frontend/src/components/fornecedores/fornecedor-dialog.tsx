"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSalvarFornecedor } from "@/lib/hooks/use-fornecedores";
import { erroDaApi, formatCep, formatCnpj, formatTelefoneFornecedor } from "@/lib/utils/fornecedores";
import type { Fornecedor, FornecedorCampos } from "@/lib/types/fornecedor";

type Campo = keyof FornecedorCampos;
type Valores = Record<Campo, string>;

const FORMATOS: Partial<Record<Campo, (valor: string) => string>> = {
  cnpj: formatCnpj,
  cep: formatCep,
  telefone: formatTelefoneFornecedor,
  uf: (v) => v.toUpperCase().slice(0, 2),
};

const CAMPOS: Array<{ campo: Campo; label: string; placeholder?: string; type?: string; largo?: boolean }> = [
  { campo: "nome", label: "Nome *", placeholder: "Como aparece no sistema" },
  { campo: "razaoSocial", label: "Razão social" },
  { campo: "cnpj", label: "CNPJ", placeholder: "00.000.000/0000-00" },
  { campo: "contato", label: "Contato ou vendedor" },
  { campo: "telefone", label: "Telefone / WhatsApp", placeholder: "(92) 99999-9999", type: "tel" },
  // type="text": quem valida e-mail e site é o servidor, com a mensagem dentro da janela.
  { campo: "email", label: "E-mail" },
  { campo: "site", label: "Site", placeholder: "www.exemplo.com.br" },
  { campo: "cep", label: "CEP", placeholder: "00000-000" },
  { campo: "endereco", label: "Endereço", placeholder: "Rua, número e complemento", largo: true },
  { campo: "bairro", label: "Bairro" },
  { campo: "cidade", label: "Cidade" },
  { campo: "uf", label: "UF", placeholder: "AM" },
];

function valoresIniciais(fornecedor?: Fornecedor): Valores {
  const campos: Campo[] = [...CAMPOS.map((c) => c.campo), "obs"];
  return Object.fromEntries(
    campos.map((campo) => {
      const valor = fornecedor?.[campo] ?? "";
      return [campo, FORMATOS[campo]?.(valor) ?? valor];
    }),
  ) as Valores;
}

function Formulario({ fornecedor, onFechar }: { fornecedor?: Fornecedor; onFechar: () => void }) {
  const salvar = useSalvarFornecedor();
  const [valores, setValores] = useState(() => valoresIniciais(fornecedor));
  const [erro, setErro] = useState<string | null>(null);

  function mudar(campo: Campo, valor: string) {
    setValores((v) => ({ ...v, [campo]: FORMATOS[campo]?.(valor) ?? valor }));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!valores.nome.trim()) {
      setErro("Informe o nome do fornecedor");
      return;
    }
    setErro(null);
    try {
      await salvar.mutateAsync({ id: fornecedor?.id, input: valores });
      toast.success(fornecedor ? "Fornecedor atualizado!" : "Fornecedor cadastrado!");
      onFechar();
    } catch (err) {
      setErro(erroDaApi(err).message ?? "Não foi possível salvar o fornecedor. Tente novamente.");
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {CAMPOS.map(({ campo, label, placeholder, type, largo }) => {
          const bloqueado = campo === "nome" && !!fornecedor?.oficial;
          return (
            <div key={campo} className={largo ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
              <Label htmlFor={`fornecedor-${campo}`}>{label}</Label>
              <Input
                id={`fornecedor-${campo}`}
                type={type ?? "text"}
                value={valores[campo]}
                placeholder={placeholder}
                disabled={bloqueado}
                onChange={(e) => mudar(campo, e.target.value)}
              />
              {bloqueado && (
                <p className="text-xs text-muted-foreground">
                  O sistema usa este nome para juntar as variações. Coloque o nome completo em Razão social.
                </p>
              )}
            </div>
          );
        })}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="fornecedor-obs">Observações</Label>
          <Textarea
            id="fornecedor-obs"
            rows={3}
            value={valores.obs}
            placeholder="Ex: prazo de entrega, pedido mínimo..."
            onChange={(e) => mudar("obs", e.target.value)}
          />
        </div>
      </div>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
        <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? "Salvando..." : "Salvar"}</Button>
      </div>
    </form>
  );
}

interface FornecedorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fornecedor?: Fornecedor;
}

/** Novo ou Editar fornecedor (specs/fornecedores/spec-v1.md). */
export function FornecedorDialog({ open, onOpenChange, fornecedor }: FornecedorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl sm:p-6 max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{fornecedor ? "Editar fornecedor" : "Novo fornecedor"}</DialogTitle>
        </DialogHeader>
        {open && <Formulario key={fornecedor?.id ?? "novo"} fornecedor={fornecedor} onFechar={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
