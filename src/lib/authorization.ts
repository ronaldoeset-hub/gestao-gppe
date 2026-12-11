import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

/**
 * Autorização server-side (defesa em profundidade, além da RLS).
 * Uso nas server actions:
 *   const auth = await requireStaff();
 *   if (!auth.ok) return { ok: false, message: auth.message };
 *   const { supabase, user, profile } = auth;
 */

export const STAFF_ROLES: readonly UserRole[] = ["admin_sme", "tecnico_gppe"];

export function isStaffRole(role: UserRole | null | undefined): boolean {
  return role === "admin_sme" || role === "tecnico_gppe";
}

/** Funções de unidade (escola). Técnico GPPE só gerencia estes perfis. */
export const UNIT_ROLES: readonly UserRole[] = [
  "gestor_escolar",
  "professor",
  "monitor",
  "secretario_escolar",
  "coordenador_pedagogico",
  "funcionario_escola",
  "conselho_escolar"
];

export function isUnitRole(role: string | null | undefined): boolean {
  return UNIT_ROLES.includes(role as UserRole);
}

export type AuthorizedProfile = {
  id: string;
  role: UserRole;
  access_status: string;
  school_unit_id: string | null;
};

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type AuthorizationResult =
  | {
      ok: true;
      supabase: SupabaseServerClient;
      user: { id: string; email?: string };
      profile: AuthorizedProfile;
      isStaff: boolean;
      isAdmin: boolean;
    }
  | { ok: false; message: string };

/** Mensagem genérica ao usuário; detalhe do erro só no log do servidor. */
export function genericDbError(context: string, error: unknown): string {
  console.error(`[educonecta] ${context}:`, error);
  return "Não foi possível concluir a operação. Tente novamente; se persistir, avise a GPPE.";
}

async function loadApprovedProfile(): Promise<AuthorizationResult> {
  let supabase: SupabaseServerClient;
  try {
    supabase = await createClient();
  } catch (error) {
    return { ok: false, message: genericDbError("configuração do Supabase", error) };
  }

  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Sessão expirada. Entre novamente para continuar." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, access_status, school_unit_id")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return { ok: false, message: genericDbError("conferência de perfil", profileError) };
  }

  // Perfil inexistente, pendente ou bloqueado nunca passa.
  if (!profile || profile.access_status !== "aprovado") {
    return {
      ok: false,
      message: "Seu acesso ainda não foi aprovado pela GPPE. Aguarde a liberação."
    };
  }

  const authorized = profile as AuthorizedProfile;
  return {
    ok: true,
    supabase,
    user: { id: user.id, email: user.email },
    profile: authorized,
    isStaff: isStaffRole(authorized.role),
    isAdmin: authorized.role === "admin_sme"
  };
}

/** Qualquer usuário aprovado (equipe GPPE ou unidade). */
export async function requireApproved(): Promise<AuthorizationResult> {
  return loadApprovedProfile();
}

/** Somente administrador SME e técnicos GPPE aprovados. */
export async function requireStaff(): Promise<AuthorizationResult> {
  const auth = await loadApprovedProfile();
  if (!auth.ok) return auth;
  if (!auth.isStaff) {
    return {
      ok: false,
      message: "Somente administrador SME e técnicos GPPE podem realizar esta ação."
    };
  }
  return auth;
}

/** Somente administrador SME aprovado. */
export async function requireAdmin(): Promise<AuthorizationResult> {
  const auth = await loadApprovedProfile();
  if (!auth.ok) return auth;
  if (!auth.isAdmin) {
    return { ok: false, message: "Somente o administrador SME pode realizar esta ação." };
  }
  return auth;
}

/**
 * Equipe GPPE acessa qualquer unidade; usuário de unidade só a própria.
 * Retorna mensagem de erro ou null quando permitido.
 */
export function unitAccessError(
  auth: Extract<AuthorizationResult, { ok: true }>,
  schoolUnitId: string
): string | null {
  if (auth.isStaff) return null;
  if (!auth.profile.school_unit_id || auth.profile.school_unit_id !== schoolUnitId) {
    return "Você só pode acessar dados da sua própria unidade.";
  }
  return null;
}
