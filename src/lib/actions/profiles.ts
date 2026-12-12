"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  genericDbError,
  isUnitRole,
  requireApproved,
  requireStaff,
  type AuthorizationResult
} from "@/lib/authorization";

type FormActionState = {
  ok: boolean;
  message: string;
};

const allowedRoles = new Set(["admin_sme", "tecnico_gppe", "gestor_escolar", "professor", "monitor", "secretario_escolar", "coordenador_pedagogico", "funcionario_escola", "conselho_escolar"]);
const allowedAccessStatuses = new Set(["pendente", "aprovado", "bloqueado"]);

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

type StaffAuth = Extract<AuthorizationResult, { ok: true }>;

/**
 * Regra decidida por Ronaldo (2026-12-11):
 * - admin_sme: tudo (aprovar qualquer um, promover, bloquear).
 * - tecnico_gppe: aprovar/bloquear/vincular SOMENTE usuário de unidade;
 *   nunca perfil staff (tecnico_gppe/admin_sme) nem a si mesmo.
 * Retorna mensagem de erro ou null quando permitido.
 */
function staffTargetError(auth: StaffAuth, targetId: string, targetRole: string | null | undefined): string | null {
  if (auth.isAdmin) return null;
  if (targetId === auth.user.id) {
    return "Você não pode alterar o próprio perfil. Peça ao administrador SME.";
  }
  if (!isUnitRole(targetRole)) {
    return "Técnico GPPE só aprova ou bloqueia usuário de escola. Perfil da equipe é só com o administrador SME.";
  }
  return null;
}

async function loadTarget(auth: StaffAuth, userId: string) {
  const { data, error } = await auth.supabase
    .from("profiles")
    .select("id,full_name,role,access_status,school_unit_id,phone")
    .eq("id", userId)
    .maybeSingle();
  if (error) return { target: null, error: genericDbError("conferência de perfil", error) };
  if (!data) return { target: null, error: "Usuário não encontrado." };
  return { target: data, error: null };
}

async function tryAuditLog(
  supabase: StaffAuth["supabase"],
  entry: {
    user_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    old_data?: Record<string, unknown>;
    new_data?: Record<string, unknown>;
  }
) {
  try {
    await supabase.from("audit_logs").insert(entry);
  } catch {
    // Trigger de auditoria já registra a alteração; falha aqui não bloqueia.
  }
}

export async function approveUser(userId: string) {
  const auth = await requireStaff();
  if (!auth.ok) return { error: auth.message };

  const { target, error: targetError } = await loadTarget(auth, userId);
  if (!target) return { error: targetError };
  const denied = staffTargetError(auth, userId, target.role);
  if (denied) return { error: denied };

  const { error } = await auth.supabase
    .from("profiles")
    .update({
      access_status: "aprovado",
      approved_at: new Date().toISOString(),
      approved_by: auth.user.id
    })
    .eq("id", userId);

  if (error) return { error: genericDbError("aprovar usuário", error) };

  await tryAuditLog(auth.supabase, {
    user_id: auth.user.id,
    action: "approve_user",
    entity_type: "profiles",
    entity_id: userId,
    old_data: { access_status: target.access_status },
    new_data: { access_status: "aprovado", approved_by: auth.user.id }
  });

  revalidatePath("/administracao");
  revalidatePath("/perfis");
  return { success: true };
}

export async function blockUser(userId: string) {
  const auth = await requireStaff();
  if (!auth.ok) return { error: auth.message };
  if (userId === auth.user.id) return { error: "Você não pode bloquear o próprio acesso." };

  const { target, error: targetError } = await loadTarget(auth, userId);
  if (!target) return { error: targetError };
  const denied = staffTargetError(auth, userId, target.role);
  if (denied) return { error: denied };

  const { error } = await auth.supabase
    .from("profiles")
    .update({ access_status: "bloqueado" })
    .eq("id", userId);

  if (error) return { error: genericDbError("bloquear usuário", error) };

  await tryAuditLog(auth.supabase, {
    user_id: auth.user.id,
    action: "block_user",
    entity_type: "profiles",
    entity_id: userId,
    old_data: { access_status: target.access_status },
    new_data: { access_status: "bloqueado" }
  });

  revalidatePath("/administracao");
  revalidatePath("/perfis");
  return { success: true };
}

export async function assignSchoolUnit(userId: string, schoolUnitId: string) {
  const auth = await requireStaff();
  if (!auth.ok) return { error: auth.message };

  const { target, error: targetError } = await loadTarget(auth, userId);
  if (!target) return { error: targetError };
  const denied = staffTargetError(auth, userId, target.role);
  if (denied) return { error: denied };

  const { error } = await auth.supabase
    .from("profiles")
    .update({ school_unit_id: schoolUnitId || null })
    .eq("id", userId);

  if (error) return { error: genericDbError("vincular unidade", error) };

  await tryAuditLog(auth.supabase, {
    user_id: auth.user.id,
    action: "assign_school_unit",
    entity_type: "profiles",
    entity_id: userId,
    old_data: { school_unit_id: target.school_unit_id },
    new_data: { school_unit_id: schoolUnitId || null }
  });

  revalidatePath("/administracao");
  revalidatePath("/perfis");
  return { success: true };
}

export async function updateProfileFromForm(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, message: auth.message };

  const userId = text(formData, "user_id");
  const fullName = text(formData, "full_name");
  const role = text(formData, "role");
  const accessStatus = text(formData, "access_status") || "aprovado";
  const schoolUnitId = text(formData, "school_unit_id");
  const phone = text(formData, "phone");

  if (!userId) return { ok: false, message: "Selecione um usuário para atualizar." };
  if (fullName.length < 3) return { ok: false, message: "Informe um nome com pelo menos 3 caracteres." };
  if (!allowedRoles.has(role)) return { ok: false, message: "Perfil informado não é válido." };
  if (!allowedAccessStatuses.has(accessStatus)) return { ok: false, message: "Status de acesso informado não é válido." };

  const { target, error: targetError } = await loadTarget(auth, userId);
  if (!target) return { ok: false, message: targetError ?? "Usuário não encontrado." };

  const denied = staffTargetError(auth, userId, target.role);
  if (denied) return { ok: false, message: denied };
  // Técnico nunca promove ninguém a staff; criar técnico/admin é só do administrador SME.
  if (!auth.isAdmin && !isUnitRole(role)) {
    return { ok: false, message: "Técnico GPPE não pode promover usuário a técnico ou administrador. Isso é só com o administrador SME." };
  }

  const payload: Record<string, unknown> = {
    full_name: fullName,
    role,
    access_status: accessStatus,
    school_unit_id: schoolUnitId || null,
    phone: phone || null
  };
  if (accessStatus === "aprovado" && target.access_status !== "aprovado") {
    payload.approved_at = new Date().toISOString();
    payload.approved_by = auth.user.id;
  }

  const { error } = await auth.supabase.from("profiles").update(payload).eq("id", userId);
  if (error) return { ok: false, message: genericDbError("atualizar perfil", error) };

  await tryAuditLog(auth.supabase, {
    user_id: auth.user.id,
    action: "update_profile",
    entity_type: "profiles",
    entity_id: userId,
    old_data: target,
    new_data: payload
  });

  revalidatePath("/administracao");
  revalidatePath("/perfis");

  return { ok: true, message: "Perfil atualizado com sucesso." };
}

export async function updateOwnProfile(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const auth = await requireApproved();
  if (!auth.ok) return { ok: false, message: auth.message };

  const fullName = text(formData, "full_name");
  const phone = text(formData, "phone");

  if (fullName.length < 3) return { ok: false, message: "Informe um nome com pelo menos 3 caracteres." };

  // Somente nome/telefone: nunca role, status ou unidade pelo próprio usuário.
  const payload = {
    full_name: fullName,
    phone: phone || null
  };

  const { error } = await auth.supabase.from("profiles").update(payload).eq("id", auth.user.id);
  if (error) return { ok: false, message: genericDbError("atualizar dados pessoais", error) };

  await tryAuditLog(auth.supabase, {
    user_id: auth.user.id,
    action: "update_own_profile",
    entity_type: "profiles",
    entity_id: auth.user.id,
    new_data: payload
  });

  revalidatePath("/perfis");
  revalidatePath("/dashboard");

  return { ok: true, message: "Dados pessoais atualizados com sucesso." };
}

export async function updateOwnPassword(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Não autenticado." };

  const password = text(formData, "password");
  const confirmation = text(formData, "password_confirmation");

  if (password.length < 8) return { ok: false, message: "Use uma senha com pelo menos 8 caracteres." };
  if (password !== confirmation) return { ok: false, message: "A confirmação de senha não confere." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: genericDbError("trocar senha", error) };

  await tryAuditLog(supabase, {
    user_id: user.id,
    action: "update_own_password",
    entity_type: "auth.users",
    entity_id: user.id
  });

  return { ok: true, message: "Senha atualizada com sucesso." };
}

/**
 * Regra decidida por Ronaldo (2026-12-11): telefone e obrigatorio para
 * todos (escola e tecnicos). Quem ja tinha cadastro sem telefone e
 * solicitado a informar no login (PhonePrompt) e salva por aqui.
 */
export async function updateOwnPhone(
  _prevState: FormActionState,
  formData: FormData
): Promise<FormActionState> {
  const auth = await requireApproved();
  if (!auth.ok) return { ok: false, message: auth.message };

  const phone = text(formData, "phone");
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) {
    return { ok: false, message: "Informe um telefone válido com DDD, ex.: (61) 99999-0000." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ phone })
    .eq("id", auth.user.id);

  if (error) return { ok: false, message: genericDbError("salvar telefone", error) };

  revalidatePath("/", "layout");
  return { ok: true, message: "Telefone salvo. Obrigado!" };
}
