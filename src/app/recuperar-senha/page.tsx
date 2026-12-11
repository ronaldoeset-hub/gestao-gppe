"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, Mail } from "lucide-react";
import { FormMessage } from "@/components/ui/form-message";
import { PasswordInput } from "@/components/password-input";
import { createClient } from "@/lib/supabase/client";

/**
 * Recuperação de senha por código de 6 dígitos (estilo Gmail).
 * Etapa 1: e-mail -> signInWithOtp (shouldCreateUser: false).
 * Etapa 2: código -> verifyOtp (type: "email") cria sessão temporária.
 * Etapa 3: nova senha -> updateUser -> dashboard.
 * O link antigo /nova-senha continua como reserva.
 * Nunca revela se o e-mail existe: a mensagem de envio é sempre a mesma.
 */

type Step = "email" | "code" | "password";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

export default function RecoverPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"neutral" | "success" | "error">("neutral");
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const prefill = new URLSearchParams(window.location.search).get("email");
    if (prefill) setEmail(prefill);
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setInterval(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") inputRefs.current[0]?.focus();
  }, [step]);

  function showMessage(text: string, tone: "neutral" | "success" | "error" = "neutral") {
    setMessage(text);
    setMessageTone(tone);
  }

  async function sendCode() {
    const target = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      showMessage("Informe um e-mail válido para receber o código.", "error");
      return;
    }
    setIsSending(true);
    showMessage("Enviando código...");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: target,
        options: { shouldCreateUser: false },
      });
      // Não revela se o e-mail existe: só limite de envios é avisado.
      if (error && /rate|limit|too many/i.test(error.message)) {
        showMessage("Muitas tentativas. Aguarde um minuto e tente de novo.", "error");
        setIsSending(false);
        return;
      }
      setDigits(Array(CODE_LENGTH).fill(""));
      setResendIn(RESEND_SECONDS);
      setStep("code");
      showMessage(
        "Se este e-mail tiver acesso ao sistema, enviamos um código de 6 dígitos. Confira a caixa de entrada e o spam.",
        "success",
      );
    } catch {
      showMessage("Não foi possível enviar o código agora. Confira a conexão e tente de novo.", "error");
    }
    setIsSending(false);
  }

  async function verifyCode(code: string) {
    if (code.length !== CODE_LENGTH || isVerifying) return;
    setIsVerifying(true);
    showMessage("Conferindo código...");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code,
        type: "email",
      });
      if (error) {
        showMessage("Código incorreto ou expirado. Confira os números ou peça um novo código.", "error");
        setDigits(Array(CODE_LENGTH).fill(""));
        inputRefs.current[0]?.focus();
        setIsVerifying(false);
        return;
      }
      setStep("password");
      showMessage("Código confirmado. Agora crie sua nova senha.", "success");
    } catch {
      showMessage("Não foi possível conferir o código agora. Tente de novo.", "error");
    }
    setIsVerifying(false);
  }

  function handleDigitChange(index: number, value: string) {
    const onlyDigits = value.replace(/\D/g, "");
    if (!onlyDigits) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }
    // Colar o código completo em qualquer campo preenche todos.
    const next = [...digits];
    for (let offset = 0; offset < onlyDigits.length && index + offset < CODE_LENGTH; offset += 1) {
      next[index + offset] = onlyDigits[offset];
    }
    setDigits(next);
    const focusIndex = Math.min(index + onlyDigits.length, CODE_LENGTH - 1);
    inputRefs.current[focusIndex]?.focus();
    const code = next.join("");
    if (code.length === CODE_LENGTH) void verifyCode(code);
  }

  function handleDigitKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  async function handleSavePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 6) {
      showMessage("A nova senha precisa ter pelo menos 6 caracteres.", "error");
      return;
    }
    if (password !== confirmPassword) {
      showMessage("As senhas informadas não conferem.", "error");
      return;
    }
    setIsSaving(true);
    showMessage("Salvando nova senha...");
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      showMessage("Não foi possível salvar a senha. Peça um novo código e tente de novo.", "error");
      setIsSaving(false);
      return;
    }
    showMessage("Senha atualizada com sucesso. Entrando...", "success");
    router.push("/dashboard");
    router.refresh();
  }

  const stepLabel =
    step === "email" ? "Passo 1 de 3 — seu e-mail" : step === "code" ? "Passo 2 de 3 — código do e-mail" : "Passo 3 de 3 — nova senha";

  return (
    <main className="grid min-h-screen bg-sme-surface lg:grid-cols-[1.15fr_0.85fr]">
      <section className="flex min-h-[42vh] flex-col justify-between bg-sme-blue p-8 text-white lg:min-h-screen lg:p-12">
        <div className="flex items-center gap-3">
          <Image
            src="/brasao-aguas-lindas.png"
            alt="Brasão de Águas Lindas de Goiás"
            width={160}
            height={211}
            className="h-16 w-auto shrink-0 object-contain"
            priority
          />
          <div>
            <p className="font-bold">Secretaria Municipal de Educação de Águas Lindas de Goiás</p>
            <p className="text-sm text-sky-100">Gerência de Projetos e Programas Educacionais (GPPE)</p>
          </div>
        </div>
        <div className="max-w-2xl">
          <p className="mb-3 inline-flex rounded-md bg-white/12 px-3 py-1 text-sm font-semibold">Recuperação de acesso</p>
          <h1 className="text-4xl font-bold leading-tight lg:text-5xl">Recupere sua senha com um código</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-sky-50">
            Igual ao Gmail: enviamos um código de 6 dígitos para o seu e-mail. Digite o código, crie a nova senha e entre.
          </p>
        </div>
        <div className="h-2 w-40 rounded-full bg-gradient-to-r from-sme-yellow via-white to-sme-red" />
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-md border border-slate-200 bg-white p-6 shadow-soft">
          <p className="text-xs font-bold uppercase tracking-wide text-sme-blue">{stepLabel}</p>

          {step === "email" ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void sendCode();
              }}
            >
              <h2 className="mt-2 text-2xl font-bold text-sme-ink">Esqueci minha senha</h2>
              <p className="mt-1 text-sm text-slate-600">Informe o e-mail cadastrado. Enviaremos um código de 6 dígitos.</p>
              <label className="mt-6 block text-sm font-semibold text-slate-700" htmlFor="recover-email">
                E-mail cadastrado
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-md border border-slate-300 px-3 focus-within:ring-2 focus-within:ring-sme-yellow">
                <Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="recover-email"
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="h-11 w-full border-0 outline-none"
                  placeholder="usuario@sme.gov.br"
                  autoComplete="email"
                />
              </div>
              <button
                type="submit"
                disabled={isSending}
                className="mt-6 h-11 w-full rounded-md bg-sme-blue px-4 text-sm font-bold text-white transition hover:bg-sme-navy focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSending ? "Enviando código..." : "Enviar código"}
              </button>
            </form>
          ) : null}

          {step === "code" ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void verifyCode(digits.join(""));
              }}
            >
              <h2 className="mt-2 text-2xl font-bold text-sme-ink">Digite o código</h2>
              <p className="mt-1 text-sm text-slate-600">
                Enviamos 6 números para <strong>{email.trim().toLowerCase()}</strong>. Pode colar o código completo.
              </p>
              <div className="mt-6 flex justify-between gap-2" role="group" aria-label="Código de 6 dígitos">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      inputRefs.current[index] = element;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    aria-label={`Dígito ${index + 1} do código`}
                    value={digit}
                    disabled={isVerifying}
                    onChange={(event) => handleDigitChange(index, event.target.value)}
                    onKeyDown={(event) => handleDigitKeyDown(index, event)}
                    className="h-14 w-full min-w-0 rounded-md border border-slate-300 text-center text-2xl font-bold text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow disabled:opacity-60"
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={isVerifying || digits.join("").length !== CODE_LENGTH}
                className="mt-6 h-11 w-full rounded-md bg-sme-blue px-4 text-sm font-bold text-white transition hover:bg-sme-navy focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isVerifying ? "Conferindo código..." : "Confirmar código"}
              </button>
              <button
                type="button"
                disabled={isSending || resendIn > 0}
                onClick={() => void sendCode()}
                className="mt-3 h-11 w-full rounded-md border border-slate-300 px-4 text-sm font-bold text-sme-ink transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {resendIn > 0 ? `Reenviar código em ${resendIn}s` : "Reenviar código"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  showMessage("");
                }}
                className="mt-3 w-full text-sm font-semibold text-sme-blue hover:text-sme-navy"
              >
                Usar outro e-mail
              </button>
            </form>
          ) : null}

          {step === "password" ? (
            <form onSubmit={handleSavePassword}>
              <h2 className="mt-2 text-2xl font-bold text-sme-ink">Crie a nova senha</h2>
              <p className="mt-1 text-sm text-slate-600">Digite e confirme. Use o olho para conferir o que digitou.</p>

              <label className="mt-6 block text-sm font-semibold text-slate-700" htmlFor="recover-password">
                Nova senha
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-md border border-slate-300 px-3 focus-within:ring-2 focus-within:ring-sme-yellow">
                <LockKeyhole className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <PasswordInput
                  id="recover-password"
                  required
                  autoFocus
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-11 w-full border-0 outline-none"
                  placeholder="Mínimo de 6 caracteres"
                  autoComplete="new-password"
                />
              </div>

              <label className="mt-4 block text-sm font-semibold text-slate-700" htmlFor="recover-confirm">
                Confirmar senha
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-md border border-slate-300 px-3 focus-within:ring-2 focus-within:ring-sme-yellow">
                <LockKeyhole className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <PasswordInput
                  id="recover-confirm"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="h-11 w-full border-0 outline-none"
                  placeholder="Repita a nova senha"
                  autoComplete="new-password"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="mt-6 h-11 w-full rounded-md bg-sme-blue px-4 text-sm font-bold text-white transition hover:bg-sme-navy focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving ? "Salvando..." : "Salvar nova senha e entrar"}
              </button>
            </form>
          ) : null}

          {message ? (
            <div className="mt-4">
              <FormMessage tone={messageTone}>{message}</FormMessage>
            </div>
          ) : null}

          <Link href="/login" className="mt-6 inline-flex text-sm font-semibold text-sme-blue hover:text-sme-navy">
            Voltar ao login
          </Link>
        </div>
      </section>
    </main>
  );
}
