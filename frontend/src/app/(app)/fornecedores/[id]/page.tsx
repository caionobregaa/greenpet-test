"use client";

import { use } from "react";
import { FornecedorDetalheView } from "@/components/fornecedores/fornecedor-detalhe";

export default function FornecedorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <FornecedorDetalheView id={id} />;
}
