"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Save } from "lucide-react";
import { updateProfileFromForm } from "@/lib/actions/profiles";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { roleLabels } from "@/lib/data";
import type { SchoolUnitOption } from "@/lib/supabase/queries";
import type { ProfileRecord, UserRole } from "@/lib/types";

type ProfileManagerProps = {
  profiles: ProfileRecord[];
  schools: SchoolUnitOption[];
  /** Só administrador SME promove a técnico/admin; técnico só gerencia usuário de escola. */
  isAdmin?: boolean;
  currentUserId?: string | null;
};

const unitRoles: UserRole[] = ["gestor_escolar", "professor", "monitor", "secretario_escolar", "coordenador_pedagogico", "funcionario_escola", "conselho_escolar"];

const roles: UserRole[] = ["admin_sme", "tecnico_gppe", "gestor_escolar", "professor", "monitor", "secretario_escolar", "coordenador_pedagogico", "funcionario_escola", "conselho_escolar"];

const initialActionState = {
  ok: false,
  message: ""
};

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending}>
      <Save className="h-4 w-4" aria-hidden="true" />
      {pending ? "Salvando" : "Salvar perfil"}
    </Button>
  );
}

export function ProfileManager({ profiles, schools, isAdmin = false, currentUserId }: ProfileManagerProps) {
  const visibleProfiles = isAdmin
    ? profiles
    : profiles.filter((profile) => unitRoles.includes(profile.role) && profile.id !== currentUserId);
  const visibleRoles = isAdmin ? roles : unitRoles;
  const [state, formAction] = useFormState(updateProfileFromForm, initialActionState);
  const [selectedUser, setSelectedUser] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("gestor_escolar");
  const [accessStatus, setAccessStatus] = useState<"pendente" | "aprovado" | "bloqueado">("aprovado");
  const [schoolUnitId, setSchoolUnitId] = useState("");
  const [phone, setPhone] = useState("");
  const tone = state.ok ? "success" : state.message ? "error" : "neutral";

  function handleSelectedUserChange(userId: string) {
    setSelectedUser(userId);

    const profile = profiles.find((item) => item.id === userId);
    if (!profile) return;

    setFullName(profile.fullName);
    setRole(profile.role);
    setPhone(profile.phone);
    setAccessStatus(profile.accessStatus ?? "aprovado");
    setSchoolUnitId(profile.schoolUnitId ?? "");
  }

  return (
    <form action={formAction} className="rounded-md border border-slate-200 bg-white p-5 shadow-soft">
      <h2 className="text-lg font-bold text-sme-ink">Atualizar usuário</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="block text-sm font-semibold text-slate-700 xl:col-span-2">
          Usuário
          <select
            name="user_id"
            value={selectedUser}
            onChange={(event) => handleSelectedUserChange(event.target.value)}
            required
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
          >
            <option value="">Selecione</option>
            {visibleProfiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.fullName} - {roleLabels[profile.role]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700 xl:col-span-2">
          Nome
          <input
            name="full_name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            required
            minLength={3}
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
          />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Perfil
          <select
            name="role"
            value={role}
            onChange={(event) => setRole(event.target.value as UserRole)}
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
          >
            {visibleRoles.map((item) => (
              <option key={item} value={item}>
                {roleLabels[item]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Acesso
          <select
            name="access_status"
            value={accessStatus}
            onChange={(event) => setAccessStatus(event.target.value as "pendente" | "aprovado" | "bloqueado")}
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
          >
            <option value="pendente">Pendente</option>
            <option value="aprovado">Aprovado</option>
            <option value="bloqueado">Bloqueado</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700 xl:col-span-2">
          Unidade vinculada
          <select
            name="school_unit_id"
            value={schoolUnitId}
            onChange={(event) => setSchoolUnitId(event.target.value)}
            disabled={!schools.length}
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
          >
            <option value="">{schools.length ? "Sem vínculo" : "Nenhuma unidade disponível"}</option>
            {schools.map((school) => (
              <option key={school.id} value={school.id}>
                {school.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Telefone
          <input
            name="phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
            placeholder="(61) 00000-0000"
          />
        </label>
      </div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FormMessage tone={tone}>{state.message || "Selecione um usuário já cadastrado para atualizar o perfil e o vínculo."}</FormMessage>
        <SubmitButton />
      </div>
    </form>
  );
}
