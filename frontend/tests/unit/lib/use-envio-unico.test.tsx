import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEnvioUnico } from "@/lib/hooks/use-envio-unico";

// specs/estoque/spec-v4.md — duplo clique em "Registrar Venda" envia uma única venda.

function Botao({ enviar }: { enviar: () => Promise<boolean> }) {
  const onClick = useEnvioUnico(enviar);
  return <button onClick={() => onClick().catch(() => {})}>Registrar Venda</button>;
}

function adiado() {
  let resolver!: (ok: boolean) => void;
  const promessa = new Promise<boolean>((r) => { resolver = r; });
  return { promessa, resolver };
}

describe("useEnvioUnico", () => {
  it("duplo clique envia uma vez só", async () => {
    const user = userEvent.setup();
    const { promessa, resolver } = adiado();
    const enviar = vi.fn(() => promessa);
    render(<Botao enviar={enviar} />);

    await user.dblClick(screen.getByRole("button"));
    await user.click(screen.getByRole("button"));
    expect(enviar).toHaveBeenCalledTimes(1);

    resolver(true);
    await promessa;
    await user.click(screen.getByRole("button"));
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("com erro, libera para tentar de novo", async () => {
    const user = userEvent.setup();
    const enviar = vi.fn(async () => false);
    render(<Botao enviar={enviar} />);

    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(2));
  });

  it("exceção também libera", async () => {
    const user = userEvent.setup();
    const enviar = vi.fn().mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce(true);
    render(<Botao enviar={enviar} />);

    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(2));
  });
});
