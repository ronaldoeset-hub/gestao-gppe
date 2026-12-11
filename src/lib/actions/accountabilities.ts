"use server";

import { revalidatePath } from "next/cache";
import { genericDbError, requireApproved, unitAccessError } from "@/lib/authorization";

type FormActionState = {
  ok: boolean;
  message: string;
};

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

export async function createAccountability(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const schoolUnitId = text(formData, "school_unit_id");
  const referencePeriod = text(formData, "reference_period");
  const dueDate = text(formData, "due_date");
  const submittedAt = text(formData, "submitted_at");

  if (!schoolUnitId) return { ok: false, message: "Selecione uma unidade escolar." };
  if (referencePeriod.length < 3) return { ok: false, message: "Informe a referencia da prestacao." };
  if (!dueDate) return { ok: false, message: "Informe o prazo da prestacao." };
  if (submittedAt && new Date(submittedAt) > new Date()) {
    return { ok: false, message: "A data de envio nao pode ser futura." };
  }

  const auth = await requireApproved();
  if (!auth.ok) return { ok: false, message: auth.message };

  const unitError = unitAccessError(auth, schoolUnitId);
  if (unitError) return { ok: false, message: unitError };

  // Escola nunca aprova a própria prestação nem grava parecer técnico:
  // status e parecer só vêm da equipe GPPE.
  const status = auth.isStaff ? text(formData, "status") || "pendente" : "pendente";
  const technicalOpinion = auth.isStaff ? text(formData, "technical_opinion") || null : null;

  const { error } = await auth.supabase.from("accountabilities").insert({
    school_unit_id: schoolUnitId,
    reference_period: referencePeriod,
    due_date: dueDate,
    submitted_at: submittedAt || null,
    status,
    technical_opinion: technicalOpinion
  });

  if (error) {
    return { ok: false, message: genericDbError("criar prestação de contas", error) };
  }

  revalidatePath("/prestacao-contas");
  revalidatePath("/central-prazos");
  revalidatePath("/dashboard");
  revalidatePath("/transparencia");

  return { ok: true, message: "Prestacao cadastrada com sucesso." };
}
