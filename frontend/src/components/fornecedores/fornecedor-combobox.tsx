"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { useFornecedores } from "@/lib/hooks/use-fornecedores";
import { chaveFornecedor } from "@/lib/utils/distribuidoras";
import { filtrarFornecedores, formatCnpj } from "@/lib/utils/fornecedores";
import { cn } from "@/lib/utils/cn";

interface FornecedorComboboxProps {
  id?: string;
  value: string;
  onChange: (nome: string) => void;
}

/** Campo Fornecedor da despesa: busca no cadastro e aceita um nome novo (specs/compras/spec-v3.md). */
export function FornecedorCombobox({ id, value, onChange }: FornecedorComboboxProps) {
  const listaId = useId();
  const { data, isLoading, isError } = useFornecedores({ situacao: "todos" });
  const [aberta, setAberta] = useState(false);
  // Ao abrir com um nome já escolhido, mostra todos; só filtra depois que a pessoa digita.
  const [filtrando, setFiltrando] = useState(false);
  const [marcada, setMarcada] = useState(-1);
  const opcaoMarcada = useRef<HTMLLIElement>(null);

  const escolhido = (data ?? []).find((f) => chaveFornecedor(f.nome) === chaveFornecedor(value));
  const opcoes = filtrarFornecedores((data ?? []).filter((f) => f.ativo), filtrando || !escolhido ? value : "");
  const inativo = !!escolhido && !escolhido.ativo;

  useEffect(() => {
    opcaoMarcada.current?.scrollIntoView?.({ block: "nearest" });
  }, [marcada]);

  function abrir() {
    if (aberta) return;
    setFiltrando(false);
    setMarcada(-1);
    setAberta(true);
  }

  function fechar() {
    setAberta(false);
    setMarcada(-1);
  }

  function escolher(nome: string) {
    onChange(nome);
    fechar();
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberta) {
        abrir();
        // A seta para baixo já marca a primeira opção, para o Enter escolher em vez de salvar.
        if (e.key === "ArrowDown") setMarcada(0);
        return;
      }
      if (opcoes.length === 0) return;
      const passo = e.key === "ArrowDown" ? 1 : -1;
      setMarcada((m) => (m < 0 ? (passo === 1 ? 0 : opcoes.length - 1) : (m + passo + opcoes.length) % opcoes.length));
    } else if (e.key === "Enter" && aberta && opcoes[marcada]) {
      e.preventDefault(); // escolhe a opção sem enviar o formulário
      escolher(opcoes[marcada].nome);
    } else if (e.key === "Escape" && aberta) {
      e.preventDefault();
      e.stopPropagation(); // fecha só a lista, não a janela da despesa
      fechar();
    }
  }

  let aviso: string | null = null;
  if (isLoading) aviso = "Carregando fornecedores...";
  else if (isError) aviso = "Não foi possível carregar a lista. Você pode digitar o nome.";
  else if (opcoes.length === 0) {
    aviso = inativo
      ? "Este fornecedor está inativo. O nome pode ser usado, e ele continua inativo."
      : "Nenhum fornecedor encontrado. O nome digitado será cadastrado como novo ao salvar.";
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={aberta}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={aberta && opcoes[marcada] ? `${listaId}-${marcada}` : undefined}
        autoComplete="off"
        value={value}
        placeholder="Busque por nome, razão social ou CNPJ"
        onClick={abrir}
        onFocus={abrir}
        onBlur={fechar}
        onKeyDown={aoTeclar}
        onChange={(e) => {
          onChange(e.target.value);
          setFiltrando(true);
          setMarcada(-1);
          setAberta(true);
        }}
      />
      {aberta && (
        // preventDefault mantém o foco no campo para o clique na opção funcionar.
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-border bg-popover py-1 shadow-lg"
        >
          {aviso && <p role="status" className="px-3 py-2 text-xs text-muted-foreground">{aviso}</p>}
          <ul id={listaId} role="listbox" aria-label="Fornecedores cadastrados">
            {opcoes.map((f, i) => (
              <li
                key={f.id}
                id={`${listaId}-${i}`}
                ref={i === marcada ? opcaoMarcada : undefined}
                role="option"
                aria-selected={i === marcada}
                onClick={() => escolher(f.nome)}
                className={cn("cursor-pointer px-3 py-2 text-sm hover:bg-muted", i === marcada && "bg-muted")}
              >
                <span className="block break-words font-medium">{f.nome}</span>
                {f.cnpj && <span className="block text-xs text-muted-foreground">{formatCnpj(f.cnpj)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
