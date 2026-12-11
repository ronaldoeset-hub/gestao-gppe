"use client";

import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  if (typeof window === "undefined") return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

/**
 * Botão discreto "Instalar app" (PWA).
 * - Android/Chrome: captura beforeinstallprompt e dispara a instalação.
 * - iPhone/iPad (sem prompt): mostra instrução curta do Safari.
 * - Some quando o app já está instalado (display-mode standalone).
 * Também registra o service worker mínimo (/sw.js).
 */
export function InstallAppButton() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showIosHint, setShowIosHint] = useState(true);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIos());

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Instalação é opcional: falha no SW não deve quebrar a tela.
      });
    }

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    }
    function onAppInstalled() {
      setInstalled(true);
      setInstallEvent(null);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (installed) return null;
  if (!installEvent && !ios) return null;

  async function handleClick() {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      setInstallEvent(null);
      return;
    }
    setShowIosHint((value) => !value);
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-sme-line bg-sme-surface px-4 text-sm font-semibold text-sme-ink transition hover:bg-sme-blue-soft focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2"
      >
        <Download className="h-4 w-4 shrink-0 text-sme-muted" aria-hidden="true" />
        Instalar app
      </button>
      {ios ? (
        <div className="mt-3 rounded-xl border border-sme-yellow bg-sme-blue-soft p-3 text-left text-sm leading-6 text-sme-ink">
          <p className="flex items-center gap-1.5 font-semibold">
            <Share className="h-4 w-4 shrink-0" aria-hidden="true" />
            No iPhone, siga estes 3 passos:
          </p>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            <li>
              Toque na <strong>barra cinza embaixo</strong> da tela (onde está o
              endereço do site) para ela abrir.
            </li>
            <li>
              Toque no <strong>quadrado com seta para cima</strong>{" "}
              (Compartilhar).
            </li>
            <li>
              Desça a lista, toque em{" "}
              <strong>Adicionar à Tela de Início</strong> e depois em{" "}
              <strong>Adicionar</strong>.
            </li>
          </ol>
        </div>
      ) : null}
    </div>
  );
}
