import { useCallback, useRef } from "react";

/**
 * Ignora uma segunda chamada enquanto a primeira não terminou (specs/estoque/spec-v4.md):
 * um duplo clique em "Registrar Venda" não pode gravar a venda duas vezes. O `disabled`
 * do botão só vale depois do próximo render; esta trava vale na hora.
 * Depois de um envio bem-sucedido continua travado (a página está saindo); com erro, libera.
 */
export function useEnvioUnico<A extends unknown[]>(fn: (...args: A) => Promise<boolean>) {
  const enviando = useRef(false);
  return useCallback(
    async (...args: A) => {
      if (enviando.current) return;
      enviando.current = true;
      let ok = false;
      try {
        ok = await fn(...args);
      } finally {
        if (!ok) enviando.current = false;
      }
    },
    [fn],
  );
}
