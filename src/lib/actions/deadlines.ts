"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/authorization";

export async function markDeadlineCompleted(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const kind = String(formData.get("kind") ?? "");

  if (!id) {
    return;
  }

  // Marcar prazo como concluído aprova prestação/regulariza conselho:
  // somente administrador SME e técnicos GPPE aprovados.
  const auth = await requireStaff();
  if (!auth.ok) {
    return;
  }

  try {
    const supabase = auth.supabase;
    if (kind === "prestacao") {
      await supabase.from("financial_accountability_reports").update({ status: "aprovado" }).eq("id", id);
      await supabase.from("accountabilities").update({ status: "regular" }).eq("id", id);
    }
    if (kind === "conselho") {
      await supabase.from("school_councils").update({ status: "regular" }).eq("id", id);
    }
  } catch (error) {
    console.error("[educonecta] concluir prazo:", error);
  }

  revalidatePath("/central-prazos");
  revalidatePath("/dashboard");
}
