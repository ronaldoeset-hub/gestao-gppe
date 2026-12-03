# GPPE Digital - Gestão Financeira Escolar

Slogan: **Transformando informacao educacional em gestao inteligente**

Sistema institucional da Gerência de Projetos e Programas Educacionais para organizar a vida financeira das unidades escolares, conselhos, recursos, prazos, documentos e prestações de contas.

## Estado dos dados

Dados ainda não validados devem permanecer identificados como demonstrativos. Informações reais somente podem ser publicadas após validação da GPPE, com acesso por perfil e unidade escolar.

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- Supabase Auth preparado
- Supabase Database/Storage preparados
- Dados mockados em `src/data/educonecta.ts`

## Modulos

- Dashboard
- Escolas
- Conselhos
- Recursos
- Biblioteca SEI
- FNDE/PDDE
- Central de Prazos
- IA Educacional
- Parceiros
- Analytics
- Relatorios
- Mural
- Feedback
- Redes Sociais
- Arquivos
- Administracao

## Como rodar localmente

```bash
npm install
npm run dev
```

Acesse:

```text
http://localhost:3000
```

## Variaveis de ambiente

Para login com Supabase em producao:

```bash
NEXT_PUBLIC_GPPE_DATA_MODE=real
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_DB_URL=
NEXT_PUBLIC_APP_URL=https://gestao-gppe.vercel.app
```

Para aplicar migrations e policies automaticamente no Supabase, defina `SUPABASE_DB_URL` com a URL PostgreSQL administrativa do projeto e rode:

```bash
npm run supabase:apply
```

Veja tambem `docs/aplicacao-automatica-supabase.md`.

## Publicacao

O projeto esta preparado para Vercel e pode usar:

- `https://gestao-gppe.vercel.app`
- dominio proprio futuro, como `gppeaguaslindassme.com.br`

Depois de alterar arquivos, suba ao GitHub a pasta preparada:

```text
C:\Users\Admin\Documents\SITE - GPPE\PUBLICAR_GITHUB_GESTAO_GPPE
```
