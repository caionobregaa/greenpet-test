"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, Eye, Trash2, Settings2, X, Tag, PackagePlus, PackageX, Pencil } from "lucide-react";
import { useCompras, useCompra, useDeleteCompra, useCreateCompra, useUpdateCompra, useImportarEstoque } from "@/lib/hooks/use-compras";
import type { Compra } from "@/lib/types/compra";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusPill } from "@/components/shared/status-pill";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateCompraSchema, UpdateCompraSchema, FORMAS_PAG, type CreateCompraInput, type UpdateCompraInput } from "@/lib/schemas/compra.schema";
import { ItensTable } from "@/components/vendas/itens-table";
import { formatBRL, todayISO } from "@/lib/utils/format";
import { Loader2 } from "lucide-react";
import { CATEGORIAS_DESPESA_PADRAO } from "@/lib/types/compra";
import { mesAtual } from "@/lib/utils/mes";
import { FornecedorCombobox } from "@/components/fornecedores/fornecedor-combobox";
import { avisoExclusao, CARTAO_CREDITO, formatDataCompra } from "@/lib/utils/parcelas";
import { ParcelamentoField } from "@/components/compras/parcelamento-field";
import { MesNavigator } from "@/components/compras/mes-navigator";

// ── Categorias (localStorage persistence) ─────────────────────────────────────

const STORAGE_KEY = "beezpet:categorias_despesa";

function loadCategorias(): string[] {
  if (typeof window === "undefined") return CATEGORIAS_DESPESA_PADRAO;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : CATEGORIAS_DESPESA_PADRAO;
  } catch {
    return CATEGORIAS_DESPESA_PADRAO;
  }
}

function saveCategorias(cats: string[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cats));
}

// ── Dialog: Gerenciar categorias ──────────────────────────────────────────────

function GerenciarCategoriasDialog({
  open,
  onOpenChange,
  categorias,
  onChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  categorias: string[];
  onChange: (cats: string[]) => void;
}) {
  const [nova, setNova] = useState("");

  function addCategoria() {
    const cat = nova.trim();
    if (!cat) return;
    if (categorias.includes(cat)) { toast.error("Categoria já existe."); return; }
    const updated = [...categorias, cat];
    onChange(updated);
    saveCategorias(updated);
    setNova("");
    toast.success("Categoria adicionada!");
  }

  function removeCategoria(cat: string) {
    if (CATEGORIAS_DESPESA_PADRAO.includes(cat)) {
      toast.error("Categorias padrão não podem ser excluídas.");
      return;
    }
    const updated = categorias.filter((c) => c !== cat);
    onChange(updated);
    saveCategorias(updated);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl sm:p-8 max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Gerenciar Categorias</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            {categorias.map((cat) => (
              <div key={cat} className="flex items-center justify-between bg-muted/30 rounded-md px-3 py-2">
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-sm font-medium">{cat}</span>
                  {CATEGORIAS_DESPESA_PADRAO.includes(cat) && (
                    <span className="text-[9px] uppercase tracking-wide text-muted-foreground bg-muted rounded px-1">padrão</span>
                  )}
                </div>
                {!CATEGORIAS_DESPESA_PADRAO.includes(cat) && (
                  <Button
                    variant="ghost" size="sm"
                    className="h-6 w-6 p-0 text-destructive/70 hover:text-destructive"
                    onClick={() => removeCategoria(cat)}
                  >
                    <X className="w-3 h-3" />
                  </Button>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-2 border-t border-border">
            <Input
              value={nova}
              onChange={(e) => setNova(e.target.value)}
              placeholder="Nova categoria..."
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCategoria(); } }}
              className="flex-1"
            />
            <Button size="sm" onClick={addCategoria}>
              <Plus className="w-3.5 h-3.5 mr-1" />Adicionar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Dialog: Nova Despesa ───────────────────────────────────────────────────────

function NovaDespesaDialog({
  open,
  onOpenChange,
  categorias,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  categorias: string[];
  onCreated?: (compra: Compra) => void;
}) {
  const create = useCreateCompra();
  const [categoria, setCategoria] = useState("Produtos Pets");

  const isProdutos = categoria === "Produtos Pets";

  const { register, handleSubmit, control, setValue, formState: { errors }, reset, watch } = useForm<CreateCompraInput>({
    resolver: zodResolver(CreateCompraSchema),
    defaultValues: {
      fornecedor: "",
      dataPedido: todayISO(),
      categoria: "Produtos Pets",
      descricaoSimples: "",
      formaPag: undefined,
      parcelas: 1,
      totalManual: undefined,
      itens: [],
    },
  });

  const watchedItens = watch("itens");
  const totalItens = (watchedItens ?? []).reduce((s: number, i: { qtd?: number; valorUnitario?: number }) => s + (Number(i?.qtd ?? 0) * Number(i?.valorUnitario ?? 0)), 0);

  const onSubmit = useCallback(async (data: CreateCompraInput) => {
    if (isProdutos && (!data.itens || data.itens.length === 0)) {
      toast.error("Adicione pelo menos um produto.");
      return;
    }
    if (!isProdutos && (!data.totalManual || data.totalManual <= 0)) {
      toast.error("Informe o valor total da despesa.");
      return;
    }
    try {
      const payload = {
        ...data,
        fornecedor: data.fornecedor || categoria,
        dataPedido: data.dataPedido || undefined,
        obs: data.obs || undefined,
        descricaoSimples: data.descricaoSimples || undefined,
        parcelas: data.formaPag === CARTAO_CREDITO ? data.parcelas : 1,
        categoria,
      };
      const compra = await create.mutateAsync(payload);
      reset({ fornecedor: "", dataPedido: todayISO(), categoria: "Produtos Pets", formaPag: undefined, parcelas: 1, itens: [] });
      setCategoria("Produtos Pets");
      onOpenChange(false);
      onCreated?.(compra);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error("Erro ao registrar despesa", { description: msg });
    }
  }, [create, reset, onOpenChange, isProdutos, categoria, onCreated]);

  function handleCategoriaChange(val: string | null) {
    if (!val) return;
    setCategoria(val);
    setValue("categoria", val);
    setValue("itens", []);
    setValue("totalManual", undefined);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl sm:p-8 max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova Despesa</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* Categoria + Data + Forma de Pagamento */}
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <Label>Categoria *</Label>
              <Select value={categoria} onValueChange={handleCategoriaChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categorias.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dataPedido">Data</Label>
              <Input type="date" {...register("dataPedido")} />
            </div>
          </div>

          {/* Forma de pagamento */}
          <div className="space-y-1.5">
            <Label>Forma de Pagamento</Label>
            <Select
              value={watch("formaPag") ?? null}
              onValueChange={(v) => { if (v) setValue("formaPag", v as typeof FORMAS_PAG[number]); }}
            >
              <SelectTrigger aria-label="Forma de Pagamento">
                <SelectValue placeholder="Selecione..." />
              </SelectTrigger>
              <SelectContent>
                {FORMAS_PAG.map((f) => (
                  <SelectItem key={f} value={f}>{f}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <ParcelamentoField
            id="nova-despesa-parcelas"
            formaPag={watch("formaPag")}
            parcelas={watch("parcelas") ?? 1}
            onChange={(n) => setValue("parcelas", n)}
            total={isProdutos ? totalItens : watch("totalManual") || 0}
            data={watch("dataPedido")}
          />

          {/* Campos específicos por categoria */}
          {isProdutos ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="nova-despesa-fornecedor">Fornecedor *</Label>
                <Controller
                  control={control}
                  name="fornecedor"
                  render={({ field }) => (
                    <FornecedorCombobox id="nova-despesa-fornecedor" value={field.value ?? ""} onChange={field.onChange} />
                  )}
                />
                {errors.fornecedor && <p className="text-xs text-destructive">{errors.fornecedor.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obs">Observações</Label>
                <Textarea {...register("obs")} rows={2} />
              </div>
              <ItensTable
                control={control as unknown as Parameters<typeof ItensTable>[0]["control"]}
                setValue={setValue as unknown as Parameters<typeof ItensTable>[0]["setValue"]}
                errors={errors.itens as Parameters<typeof ItensTable>[0]["errors"]}
                showPesoKg
                useCusto
              />
              {(errors.itens as { message?: string } | undefined)?.message && (
                <p className="text-xs text-destructive">{(errors.itens as { message?: string }).message}</p>
              )}
              {isProdutos && (
                <div className="flex justify-end">
                  <div className="text-right">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Total da despesa</p>
                    <p className="text-xl font-bold text-primary tabular-nums">{formatBRL(totalItens)}</p>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="fornecedor">Fonte / Referência</Label>
                <Input {...register("fornecedor")} placeholder={`Ex: ${categoria}...`} />
              </div>
              <div className="space-y-1.5">
                <Label>Descrição do Gasto</Label>
                <Textarea
                  {...register("descricaoSimples")}
                  rows={3}
                  placeholder="Descreva o gasto em detalhes..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nova-despesa-total">Valor Total (R$) *</Label>
                <Input
                  id="nova-despesa-total"
                  type="number"
                  step="0.01"
                  min="0"
                  {...register("totalManual", { valueAsNumber: true })}
                  placeholder="0,00"
                />
                {errors.totalManual && <p className="text-xs text-destructive">{errors.totalManual.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obs">Observações</Label>
                <Textarea {...register("obs")} rows={2} />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-4 mt-1 border-t border-border/60">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="text-muted-foreground">Cancelar</Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Salvando...</> : "Registrar Despesa"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Dialog: Editar Despesa ────────────────────────────────────────────────────

function EditarDespesaDialog({
  id,
  onOpenChange,
  categorias,
}: {
  id: string | null;
  onOpenChange: (o: boolean) => void;
  categorias: string[];
}) {
  const { data: compra, isLoading, isFetching } = useCompra(id ?? "");
  const update = useUpdateCompra();

  const { register, handleSubmit, control, setValue, formState: { errors }, reset, watch } = useForm<UpdateCompraInput>({
    resolver: zodResolver(UpdateCompraSchema),
  });

  // Populate form when compra loads
  const [categoria, setCategoria] = useState("Produtos Pets");
  const isProdutos = categoria === "Produtos Pets";

  // Preenche uma vez por abertura, e só com a resposta nova do servidor: a guardada no
  // navegador pode ser de antes da última edição.
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    if (!compra || isFetching || synced) return;
    setCategoria(compra.categoria);
    reset({
      fornecedor: compra.fornecedor ?? "",
      dataPedido: compra.dataPedido?.slice(0, 10) ?? "",
      categoria: compra.categoria,
      descricaoSimples: compra.descricaoSimples ?? "",
      formaPag: (compra.formaPag as typeof FORMAS_PAG[number]) ?? undefined,
      parcelas: compra.parcelas,
      totalManual: compra.categoria !== "Produtos Pets" ? compra.total : undefined,
      obs: compra.obs ?? "",
      itens: compra.categoria === "Produtos Pets"
        ? compra.itens.map((i) => ({ produtoId: i.produtoId ?? undefined, nome: i.nome, qtd: i.qtd, pesoKg: i.pesoKg ?? null, valorUnitario: i.valorUnitario }))
        : [],
    });
    setSynced(true);
  }, [compra, isFetching, synced, reset]);

  const watchedItens = watch("itens");
  const totalItens = (watchedItens ?? []).reduce((s: number, i: { qtd?: number; valorUnitario?: number }) => s + (Number(i?.qtd ?? 0) * Number(i?.valorUnitario ?? 0)), 0);

  const onSubmit = useCallback(async (data: UpdateCompraInput) => {
    if (!id) return;
    if (isProdutos && compra?.itens.length && !data.itens?.length) {
      toast.error("Deixe pelo menos um produto na despesa.");
      return;
    }
    try {
      await update.mutateAsync({
        id,
        input: {
          ...data,
          fornecedor: data.fornecedor || categoria,
          parcelas: data.formaPag === CARTAO_CREDITO ? data.parcelas : 1,
          categoria,
          itens: isProdutos ? data.itens : [],
        },
      });
      toast.success("Despesa atualizada!");
      setSynced(false);
      onOpenChange(false);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error("Erro ao atualizar despesa", { description: msg });
    }
  }, [id, update, onOpenChange, categoria, isProdutos, compra]);

  function handleClose() {
    setSynced(false);
    onOpenChange(false);
  }

  return (
    <Dialog open={!!id} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="sm:max-w-5xl sm:p-8 max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar Despesa</DialogTitle>
        </DialogHeader>
        {isLoading || !synced ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <Label>Categoria *</Label>
                <Select value={categoria} onValueChange={(v) => { if (v) { setCategoria(v); setValue("categoria", v); } }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Data</Label>
                <Input type="date" {...register("dataPedido")} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Forma de Pagamento</Label>
              <Select
                value={watch("formaPag") ?? ""}
                onValueChange={(v) => { if (v) setValue("formaPag", v as typeof FORMAS_PAG[number]); }}
              >
                <SelectTrigger aria-label="Forma de Pagamento"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {FORMAS_PAG.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <ParcelamentoField
              id="editar-despesa-parcelas"
              formaPag={watch("formaPag")}
              parcelas={watch("parcelas") ?? 1}
              onChange={(n) => setValue("parcelas", n)}
              total={!isProdutos ? watch("totalManual") || 0 : watchedItens?.length ? totalItens : compra?.total ?? 0}
              data={watch("dataPedido")}
            />

            {isProdutos ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="editar-despesa-fornecedor">Fornecedor *</Label>
                  <Controller
                    control={control}
                    name="fornecedor"
                    render={({ field }) => (
                      <FornecedorCombobox id="editar-despesa-fornecedor" value={field.value ?? ""} onChange={field.onChange} />
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Observações</Label>
                  <Textarea {...register("obs")} rows={2} />
                </div>
                <ItensTable
                  control={control as unknown as Parameters<typeof ItensTable>[0]["control"]}
                  setValue={setValue as unknown as Parameters<typeof ItensTable>[0]["setValue"]}
                  errors={errors.itens as Parameters<typeof ItensTable>[0]["errors"]}
                  showPesoKg
                  useCusto
                />
                <div className="flex justify-end">
                  <div className="text-right">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Total da despesa</p>
                    <p className="text-xl font-bold text-primary tabular-nums">{formatBRL(totalItens)}</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>Fonte / Referência</Label>
                  <Input {...register("fornecedor")} placeholder={`Ex: ${categoria}...`} />
                </div>
                <div className="space-y-1.5">
                  <Label>Descrição do Gasto</Label>
                  <Textarea {...register("descricaoSimples")} rows={3} placeholder="Descreva o gasto em detalhes..." />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="editar-despesa-total">Valor Total (R$) *</Label>
                  <Input id="editar-despesa-total" type="number" step="0.01" min="0" {...register("totalManual", { valueAsNumber: true })} placeholder="0,00" />
                  {errors.totalManual && <p className="text-xs text-destructive">{errors.totalManual.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Observações</Label>
                  <Textarea {...register("obs")} rows={2} />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-4 mt-1 border-t border-border/60">
              <Button type="button" variant="ghost" onClick={handleClose} className="text-muted-foreground">Cancelar</Button>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Salvando...</> : "Salvar Alterações"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Dialog: Importar para o Estoque ───────────────────────────────────────────

function ImportarEstoqueDialog({
  compra,
  onClose,
}: {
  compra: Compra | null;
  onClose: () => void;
}) {
  const importar = useImportarEstoque();
  const itensComProduto = compra?.itens.filter((i) => i.produtoId) ?? [];
  const open = !!compra;

  async function handleImportar() {
    if (!compra) return;
    try {
      const result = await importar.mutateAsync(compra.id);
      toast.success(`${result.importados} ${result.importados === 1 ? "item importado" : "itens importados"} para o estoque!`);
    } catch {
      toast.error("Erro ao importar para o estoque.");
    } finally {
      onClose();
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-5xl sm:p-8 max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-primary" />
            Importar para o Estoque?
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Deseja lançar automaticamente os produtos desta despesa no estoque físico da loja?
          </p>

          {itensComProduto.length > 0 ? (
            <div className="rounded-md border border-border/60 overflow-hidden">
              <div className="bg-muted/40 px-3 py-2 border-b border-border/60">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {itensComProduto.length} {itensComProduto.length === 1 ? "produto" : "produtos"} serão adicionados ao estoque
                </p>
              </div>
              <ul className="divide-y divide-border/40">
                {itensComProduto.map((item) => (
                  <li key={item.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                    <span className="font-medium">{item.nome}</span>
                    <span className="text-muted-foreground tabular-nums">
                      +{item.qtd} {item.qtd === 1 ? "unidade" : "unidades"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-md bg-muted/30 border border-border/50 px-4 py-3 text-sm text-muted-foreground">
              Nenhum item desta despesa está vinculado a um produto do catálogo. Nada será importado.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose} className="gap-1.5">
              <PackageX className="w-4 h-4" />
              Não, obrigado
            </Button>
            <Button onClick={handleImportar} disabled={importar.isPending || itensComProduto.length === 0} className="gap-1.5">
              {importar.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" />Importando...</>
                : <><PackagePlus className="w-4 h-4" />Sim, importar para o estoque</>
              }
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Página principal ──────────────────────────────────────────────────────────

export default function DespesasPage() {
  const [mes, setMes] = useState(mesAtual);
  const [page, setPage] = useState(1);
  const [newOpen, setNewOpen] = useState(false);
  const [gerenciarOpen, setGerenciarOpen] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<Compra | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [importarCompra, setImportarCompra] = useState<Compra | null>(null);
  const [categorias, setCategorias] = useState<string[]>(loadCategorias);

  const { data, isLoading } = useCompras({ mes, page, limit: 20 });

  function handleMesChange(novo: string) {
    setMes(novo);
    setPage(1);
  }
  const deleteCompra = useDeleteCompra();

  function handleCreated(compra: Compra) {
    toast.success(compra.parcelas > 1 ? `Despesa registrada em ${compra.parcelas}x.` : "Despesa registrada com sucesso!");
    if (compra.categoria === "Produtos Pets" && compra.itens.some((i) => i.produtoId)) {
      setImportarCompra(compra);
    }
  }

  async function handleDelete() {
    if (!paraExcluir) return;
    try { await deleteCompra.mutateAsync(paraExcluir.id); toast.success("Despesa excluída!"); }
    catch { toast.error("Erro ao excluir despesa."); }
    finally { setParaExcluir(null); }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold">Despesas</h1>
          <p className="text-sm text-muted-foreground">Controle de despesas da empresa</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setGerenciarOpen(true)}>
            <Settings2 className="w-4 h-4 mr-2" />Categorias
          </Button>
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />Nova Despesa
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <MesNavigator mes={mes} onChange={handleMesChange} />
        <div className="bg-card rounded-xl border border-border shadow-sm px-5 py-3 text-right">
          <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">Total do mês</p>
          {isLoading ? (
            <Skeleton className="h-7 w-32 mt-1 ml-auto" />
          ) : (
            <>
              <p className="text-xl font-bold text-primary tabular-nums" data-testid="total-mes">{formatBRL(data?.meta.totalValor ?? 0)}</p>
              <p className="text-xs text-muted-foreground">
                {data?.meta.total ?? 0} {data?.meta.total === 1 ? "lançamento" : "lançamentos"} · canceladas não somam
              </p>
            </>
          )}
        </div>
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50">
                <th className="text-left px-3 sm:px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Data</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide hidden sm:table-cell">Categoria</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide hidden md:table-cell">Descrição / Fornecedor</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide hidden sm:table-cell">Status</th>
                <th className="text-right px-2 sm:px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Total</th>
                <th className="px-1 sm:px-4 py-3 sm:w-24"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-t border-border">
                  {Array.from({ length: 6 }).map((_, j) => <td key={j} className={cn("px-4 py-3", (j === 1 || j === 3) && "hidden sm:table-cell", j === 2 && "hidden md:table-cell")}><Skeleton className="h-4 w-full" /></td>)}
                </tr>
              )) : data?.data.length === 0 ? (
                <tr><td colSpan={6}><EmptyState message="Nenhuma despesa neste mês" /></td></tr>
              ) : data?.data.map((c) => (
                <tr key={`${c.id}-${c.parcela?.numero ?? 0}`} className="border-t border-border hover:bg-accent/30 transition-colors">
                  <td className="px-3 sm:px-4 py-3 text-muted-foreground">
                    {formatDataCompra(c.parcela?.data ?? c.dataPedido)}
                    <div className="sm:hidden mt-1.5 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold bg-accent text-foreground px-2 py-0.5 rounded-full">
                          <Tag className="w-2.5 h-2.5" />{c.categoria}
                        </span>
                        <StatusPill status={c.status} />
                      </div>
                      <p className="text-xs text-foreground [overflow-wrap:anywhere] line-clamp-2">{c.descricaoSimples || c.fornecedor}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold bg-accent px-2 py-0.5 rounded-full">
                      <Tag className="w-2.5 h-2.5" />{c.categoria}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {c.descricaoSimples
                      ? <span className="truncate max-w-[200px] block">{c.descricaoSimples}</span>
                      : <span className="font-medium text-foreground">{c.fornecedor}</span>
                    }
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell"><StatusPill status={c.status} /></td>
                  <td className="px-2 sm:px-4 py-3 text-right align-top sm:align-middle whitespace-nowrap">
                    <span className="font-bold text-primary font-mono">{formatBRL(c.parcela?.valor ?? c.total)}</span>
                    {c.parcela && c.parcelas > 1 && (
                      <span className="block text-xs text-muted-foreground">
                        <span className="block font-semibold text-foreground">Parcela {c.parcela.numero}/{c.parcelas}</span>
                        Total {formatBRL(c.total)}
                      </span>
                    )}
                  </td>
                  <td className="px-1 sm:px-4 py-3 align-top sm:align-middle">
                    <div className="flex flex-col sm:flex-row items-center gap-1 justify-end">
                      <Link href={`/compras/${c.id}`} aria-label="Ver despesa" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8 w-8 p-0")}>
                        <Eye className="w-3.5 h-3.5" />
                      </Link>
                      <Button variant="ghost" size="sm" aria-label="Editar despesa" className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground" onClick={() => setEditId(c.id)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label="Excluir despesa" className="h-8 w-8 p-0 text-destructive hover:text-destructive" onClick={() => setParaExcluir(c)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data?.meta && <div className="px-4 pb-4"><PaginationBar meta={data.meta} onPageChange={setPage} /></div>}
      </div>

      <NovaDespesaDialog open={newOpen} onOpenChange={setNewOpen} categorias={categorias} onCreated={handleCreated} />
      <EditarDespesaDialog id={editId} onOpenChange={(o) => { if (!o) setEditId(null); }} categorias={categorias} />
      <ImportarEstoqueDialog compra={importarCompra} onClose={() => setImportarCompra(null)} />
      <GerenciarCategoriasDialog
        open={gerenciarOpen}
        onOpenChange={setGerenciarOpen}
        categorias={categorias}
        onChange={setCategorias}
      />
      <ConfirmDialog
        open={!!paraExcluir}
        onOpenChange={(o) => { if (!o) setParaExcluir(null); }}
        title="Excluir despesa?"
        description={avisoExclusao(paraExcluir?.parcelas)}
        onConfirm={handleDelete}
        loading={deleteCompra.isPending}
      />
    </div>
  );
}
