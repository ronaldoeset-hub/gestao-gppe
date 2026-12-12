"use client";

import { useActionState } from "react";
import { Phone } from "lucide-react";
import { updateOwnPhone } from "@/lib/actions/profiles";

/**
 * Regra decidida por Ronaldo (2026-12-11): telefone obrigatorio para
 * todos, inclusive tecnicos. Quem ja tinha cadastro sem telefone ve
 * esta solicitacao ao entrar, ate informar o numero.
 */
export function PhonePrompt() {
  const [state, formAction, pending] = useActionState(updateOwnPhone, {
    ok: false,
    message: ""
  });

  if (state.ok) return null;

  return (
    <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <p className="flex items-center gap-2 font-semibold text-amber-900">
        <Phone className="h-5 w-5" aria-hidden="true" />
        Falta seu telefone
      </p>
      <p className="mt-1 text-sm text-amber-800">
        Para a GPPE conseguir falar com você sobre prazos e avisos, informe seu
        telefone com DDD (WhatsApp). É rapidinho e só precisa fazer uma vez.
      </p>
      <form action={formAction} className="mt-3 flex flex-wrap items-center gap-2">
        <input
          name="phone"
          required
          minLength={10}
          inputMode="tel"
          placeholder="(61) 99999-0000"
          className="h-11 w-64 rounded-lg border border-amber-300 bg-white px-3 outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-lg bg-amber-600 px-4 font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Salvando..." : "Salvar telefone"}
        </button>
      </form>
      {state.message ? (
        <p className="mt-2 text-sm font-medium text-red-700">{state.message}</p>
      ) : null}
    </div>
  );
}
