import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0A3149"
};

export const metadata: Metadata = {
  title: {
    default: "EduConecta GPPE | Secretaria Municipal de Educação de Águas Lindas de Goiás",
    template: "%s | EduConecta GPPE"
  },
  description: "Sistema da Gerência de Projetos e Programas Educacionais (GPPE) da Secretaria Municipal de Educação de Águas Lindas de Goiás para gestão de recursos, conselhos escolares e prestação de contas.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "SME/GPPE",
    statusBarStyle: "default"
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  openGraph: {
    title: "EduConecta GPPE | Secretaria Municipal de Educação de Águas Lindas de Goiás",
    description: "Painel interno para gestão escolar, conselhos, prazos, documentos e recursos.",
    type: "website",
    locale: "pt_BR"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;0,9..144,600;0,9..144,700;1,9..144,300&family=Public+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
