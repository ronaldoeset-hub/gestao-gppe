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

// Somente PDF e imagens. Extensão E MIME precisam bater.
const ALLOWED_TYPES: Record<string, string[]> = {
  pdf: ["application/pdf"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"]
};
const MAX_SIZE = 25 * 1024 * 1024;

export async function createDocument(_state: FormActionState, formData: FormData): Promise<FormActionState> {
  const file = formData.get("file");
  const title = text(formData, "title");
  const schoolUnitId = text(formData, "school_unit_id");
  const category = text(formData, "category");

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Selecione um arquivo antes de enviar." };
  }

  if (file.size > MAX_SIZE) {
    return { ok: false, message: "O arquivo deve ter no maximo 25 MB." };
  }

  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowedMimes = ALLOWED_TYPES[extension];
  if (!allowedMimes || !allowedMimes.includes(file.type)) {
    return {
      ok: false,
      message: "Formato não permitido. Envie apenas PDF ou imagem (PNG, JPG ou WEBP)."
    };
  }

  if (!schoolUnitId) return { ok: false, message: "Selecione uma unidade escolar." };
  if (title.length < 3) return { ok: false, message: "Informe um titulo com pelo menos 3 caracteres." };
  if (!category) return { ok: false, message: "Selecione a categoria do documento." };

  const auth = await requireApproved();
  if (!auth.ok) return { ok: false, message: auth.message };

  // Escola só envia documento da própria unidade; GPPE, de qualquer uma.
  const unitError = unitAccessError(auth, schoolUnitId);
  if (unitError) return { ok: false, message: unitError };

  const supabase = auth.supabase;
  // Nome imprevisível, sem reaproveitar o nome original do arquivo.
  const storagePath = `${schoolUnitId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("documentos")
    .upload(storagePath, file, { upsert: false, contentType: file.type });

  if (uploadError) {
    return { ok: false, message: genericDbError("upload de documento", uploadError) };
  }

  const { error: insertError } = await supabase.from("documents").insert({
    school_unit_id: schoolUnitId,
    uploaded_by: auth.user.id,
    title,
    category,
    storage_path: storagePath,
    mime_type: file.type,
    file_size: file.size
  });

  if (insertError) {
    // Não deixa arquivo órfão no bucket se o registro falhar.
    await supabase.storage.from("documentos").remove([storagePath]);
    return { ok: false, message: genericDbError("registrar documento", insertError) };
  }

  revalidatePath("/documentos");
  revalidatePath("/diagnostico-dados");
  revalidatePath("/dashboard");

  return { ok: true, message: "Documento enviado e registrado com sucesso." };
}
