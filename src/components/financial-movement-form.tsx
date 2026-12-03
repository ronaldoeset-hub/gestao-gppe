"use client";

import { useState } from "react";
import type { FinancialAllocation } from "@/lib/types";

type Props = { allocations: FinancialAllocation[] };

export function FinancialMovementForm({ allocations }: Props) {
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(formData: FormData) {
    setSaving(true);
    setMessage("");
    const response = await fetch("/api/financeiro/movimentos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.fromEntries(formData.entries()))
    });
    const result = await response.json().catch(() => ({ error: "Resposta inválida do servidor." }));
    setSaving(false);
    setMessage(response.ok ? "Lançamento salvo. Atualize a página para conferir o saldo." : result.error ?? "Não foi possível salvar.");
    if (response.ok) window.location.reload();
  }

  if (allocations.length === 0) {
    return <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Cadastre primeiro uma conta por unidade, programa e tipo de recurso.</p>;
  }

  return (
    <form action={submit} className="mb-5 grid gap-3 rounded-xl border border-sme-line bg-sme-surface p-4 md:grid-cols-2 xl:grid-cols-6">
      <label className="grid gap-1 text-sm font-semibold xl:col-span-2">Conta financeira
        <select name="allocation_id" required className="h-11 rounded-lg border border-sme-line bg-white px-3">
          <option value="">Selecione</option>
          {allocations.map((item) => <option key={item.id} value={item.id}>{item.school} · {item.program} · {item.resourceType}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Tipo
        <select name="movement_type" required className="h-11 rounded-lg border border-sme-line bg-white px-3">
          <option value="credito">Crédito</option>
          <option value="rendimento">Rendimento</option>
          <option value="despesa">Despesa</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Valor
        <input name="amount" type="number" min="0.01" step="0.01" required className="h-11 rounded-lg border border-sme-line bg-white px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold">Data
        <input name="paid_at" type="date" required className="h-11 rounded-lg border border-sme-line bg-white px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold">Documento
        <input name="document_number" maxLength={80} className="h-11 rounded-lg border border-sme-line bg-white px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold md:col-span-2 xl:col-span-5">Descrição
        <input name="description" required maxLength={300} className="h-11 rounded-lg border border-sme-line bg-white px-3" />
      </label>
      <button disabled={saving} className="h-11 self-end rounded-lg bg-sme-navy px-4 font-bold text-white disabled:opacity-60">{saving ? "Salvando..." : "Salvar lançamento"}</button>
      {message ? <p role="status" className="text-sm font-semibold md:col-span-2 xl:col-span-6">{message}</p> : null}
    </form>
  );
}
