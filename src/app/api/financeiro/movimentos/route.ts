import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES = new Set(["credito", "rendimento", "despesa"]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Faça login para registrar o lançamento." }, { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("access_status").eq("id", user.id).maybeSingle();
  if (profile?.access_status !== "aprovado") return NextResponse.json({ error: "Seu acesso ainda não foi aprovado pela GPPE." }, { status: 403 });

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const allocationId = typeof body?.allocation_id === "string" ? body.allocation_id : "";
  const movementType = typeof body?.movement_type === "string" ? body.movement_type : "";
  const amount = Number(body?.amount);
  const paidAt = typeof body?.paid_at === "string" ? body.paid_at : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const documentNumber = typeof body?.document_number === "string" ? body.document_number.trim() : "";

  if (!/^[0-9a-f-]{36}$/i.test(allocationId) || !ALLOWED_TYPES.has(movementType) || !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(paidAt) || !description) {
    return NextResponse.json({ error: "Revise conta, tipo, valor, data e descrição." }, { status: 400 });
  }

  const { error } = await supabase.from("financial_movements").insert({
    allocation_id: allocationId,
    movement_type: movementType,
    amount: Math.round(amount * 100) / 100,
    paid_at: paidAt,
    issued_at: paidAt,
    document_number: documentNumber || null,
    description,
    status: "confirmado"
  });

  if (error) return NextResponse.json({ error: "O lançamento não foi autorizado para esta unidade ou a atualização do banco ainda não foi aplicada." }, { status: 403 });
  revalidatePath("/recursos");
  return NextResponse.json({ ok: true });
}
