import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Middleware ÚNICO do EduConecta GPPE (src/middleware.ts — mesmo nível de src/app).
 * O middleware.ts da raiz foi removido (regras conflitantes).
 *
 * Fail-closed: sem configuração do Supabase, ou em modo mock em produção,
 * nenhuma rota protegida é liberada.
 */

// Páginas públicas explícitas. Nada de /api/ genérico nem /controle-financeiro.
const PUBLIC_PREFIXES = [
  "/login",
  "/cadastro",
  "/nova-senha",
  "/recuperar-senha",
  "/aguardando-aprovacao",
  "/acesso-bloqueado",
  "/aviso-institucional",
  "/recursos-educacionais",
  "/auth/logout"
];

// Só administrador SME + técnicos GPPE.
const STAFF_ONLY_PREFIXES = ["/historico", "/relatorios"];

// Só administrador SME.
const ADMIN_ONLY_PREFIXES = ["/admin"];

const STAFF_ROLES = new Set(["admin_sme", "tecnico_gppe"]);

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function deny(request: NextRequest, pathname: string, status: number, target: string) {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status });
  }
  const url = request.nextUrl.clone();
  url.pathname = target;
  url.search = "";
  return NextResponse.redirect(url);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = matches(pathname, PUBLIC_PREFIXES);
  const isApi = pathname.startsWith("/api/");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const mockMode = process.env.NEXT_PUBLIC_GPPE_DATA_MODE === "mock";
  const isProduction = process.env.NODE_ENV === "production";

  // Mock só fora de produção (desenvolvimento local demonstrativo).
  if (mockMode && !isProduction) {
    return NextResponse.next();
  }

  // Fail-closed: sem Supabase configurado (ou mock em produção),
  // rota protegida não abre — vai para o login / 503 na API.
  if (mockMode || !supabaseUrl || !supabaseAnonKey) {
    if (isPublic) return NextResponse.next();
    if (isApi) {
      return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
    }
    return deny(request, pathname, 503, "/login");
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      }
    }
  });

  const {
    data: { user }
  } = await supabase.auth.getUser();

  // Sem login: só páginas públicas explícitas.
  if (!user) {
    if (isPublic) return response;
    return deny(request, pathname, 401, "/login");
  }

  // Recuperação de senha e logout funcionam com a sessão temporária,
  // sem exigir perfil aprovado.
  if (matches(pathname, ["/nova-senha", "/recuperar-senha", "/auth/logout"])) {
    return response;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("access_status, role")
    .eq("id", user.id)
    .maybeSingle();

  // Perfil inexistente = pendente. Nunca passa.
  const status = profile?.access_status ?? "pendente";
  const role = profile?.role ?? null;

  if (status === "bloqueado") {
    if (pathname.startsWith("/acesso-bloqueado")) return response;
    return deny(request, pathname, 403, "/acesso-bloqueado");
  }

  if (status !== "aprovado") {
    if (pathname.startsWith("/aguardando-aprovacao")) return response;
    return deny(request, pathname, 403, "/aguardando-aprovacao");
  }

  // Aprovado não fica nas páginas de entrada/espera.
  if (
    matches(pathname, ["/login", "/cadastro", "/aguardando-aprovacao", "/acesso-bloqueado"])
  ) {
    return deny(request, pathname, 403, "/dashboard");
  }

  if (matches(pathname, ADMIN_ONLY_PREFIXES) && role !== "admin_sme") {
    return deny(request, pathname, 403, "/dashboard");
  }

  if (matches(pathname, STAFF_ONLY_PREFIXES) && !(role && STAFF_ROLES.has(role))) {
    return deny(request, pathname, 403, "/dashboard");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|txt|xml|js)$).*)"
  ]
};
