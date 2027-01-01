import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import { Check, Eye, EyeOff, Mail } from "lucide-react";
import { toast } from "sonner";
import { setWelcome } from "@/components/app/entry";
import { AppThemeToggle, Blocks, Brand, Field, IconButton, InkCard, InkRow, Rise, Status, useDocumentTitle, useTx } from "@/components/app/kit";
import { Signature } from "@/components/landing/shared";
import LanguageSelector from "@/components/LanguageSelector";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { getInvitation } from "@/services/userService";

const isRecoveryLink = () =>
  window.location.hash.includes("type=recovery") || new URLSearchParams(window.location.search).get("type") === "recovery";

const Auth = () => {
  const navigate = useNavigate();
  const destination: string = useLocation().state?.from ?? '/dashboard';
  const { signIn, signUp, signOut, user } = useAuth();
  const { t } = useLanguage();
  const tx = useTx();
  const reduceMotion = useReducedMotion();
  useDocumentTitle(tx("Ingresar", "Sign in"));
  const [resetSent, setResetSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [inviteToken] = useState(() => new URLSearchParams(window.location.search).get('invite'));
  const [invitation, setInvitation] = useState<{ email: string; company_name: string } | null>(null);
  const [inviteState, setInviteState] = useState<'none' | 'checking' | 'invalid' | 'error'>(inviteToken ? 'checking' : 'none');
  const isInvitedSignup = !!invitation;
  const [viewMode, setViewMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>('login');

  useEffect(() => {
    // El enlace de recuperación ya trae la sesión iniciada: primero se cambia la contraseña.
    if (user && !inviteToken && !isRecoveryLink()) {
      navigate(destination);
    }
  }, [user, navigate, inviteToken, destination]);

  useEffect(() => {
    if (isRecoveryLink()) {
      setViewMode('reset');
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (inviteToken) {
      setViewMode('signup');
      getInvitation(inviteToken)
        .then((found) => {
          setInvitation(found);
          if (found) setEmail(found.email);
          setInviteState(found ? 'none' : 'invalid');
        })
        .catch((error) => {
          console.error('Error al buscar la invitación:', error);
          setInviteState('error');
        });
    } else if (params.get('plan') || params.get('invited_email') || params.get('mode') === 'signup') {
      // El registro es solo por invitación: se muestra el aviso.
      setViewMode('signup');
    }
  }, [inviteToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (viewMode === 'signup' && !isInvitedSignup) {
      toast.error(t('auth.restrictedDesc'));
      return;
    }

    if (viewMode === 'forgot') {
      if (!email) {
        toast.error(t('auth.toastEnterEmail'));
        return;
      }
      setIsLoading(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth?type=recovery`,
        });
        if (error) throw error;
        setResetSent(true);
      } catch (err: any) {
        toast.error(`Error: ${err.message || err}`);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (viewMode === 'reset') {
      if (!password) {
        toast.error(t('auth.toastEnterNewPass'));
        return;
      }
      if (password.length < 6) {
        toast.error(t('auth.toastPassLength'));
        return;
      }
      setIsLoading(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        toast.success(t('auth.toastPassUpdated'));
        navigate(destination);
      } catch (err: any) {
        toast.error(`Error: ${err.message || err}`);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!email || !password) {
      toast.error(t('auth.toastFillAll'));
      return;
    }

    if (viewMode === 'signup' && !name) {
      toast.error(t('auth.toastFillName'));
      return;
    }

    if (password.length < 6) {
      toast.error(t('auth.toastPassLength'));
      return;
    }

    setIsLoading(true);

    try {
      if (viewMode === 'login') {
        setWelcome("back");
        const { error } = await signIn(email, password);
        if (error) {
          setWelcome(null);
          if (error.message.includes('Invalid login credentials')) {
            toast.error(t('auth.toastInvalidCreds'));
          } else {
            toast.error(error.message);
          }
          return;
        }
        navigate(destination);
      } else {
        setWelcome("new");
        const { data, error } = await signUp(email, password, name, inviteToken!);
        if (!data?.session) setWelcome(null);
        if (error) {
          console.error("Signup error returned:", error);
          if (error.message.includes('already registered')) {
            toast.error(t('auth.toastEmailRegistered'));
          } else if (error.message.includes('rate limit')) {
            toast.error(t('auth.toastRateLimit'));
          } else if (/database error|pending invitation/i.test(error.message)) {
            // La base rechaza el alta cuando la invitación se canceló o ya se usó
            toast.error(tx("La invitación ya no sirve. Pedile una nueva al administrador de tu empresa.", "The invitation is no longer valid. Ask your company administrator for a new one."));
          } else {
            toast.error(`${t('auth.toastSignupError')}: ${error.message}`);
          }
          return;
        }
        if (!data?.user || !data.user.identities?.length) {
          toast.error(t('auth.toastAccountFail'));
          return;
        }
        if (!data.session) {
          toast.success(t('auth.toastConfirmEmail'));
          setViewMode('login');
          return;
        }
        navigate(destination);
      }
    } catch (err: any) {
      setWelcome(null);
      console.error("Signup exception caught:", err);
      toast.error(`Error: ${err?.message || err}`);
    } finally {
      setIsLoading(false);
    }
  };

  if (user && !inviteToken && !isRecoveryLink()) return null;

  const goToLogin = () => {
    setResetSent(false);
    setViewMode("login");
  };

  const restricted = viewMode === "signup" && !isInvitedSignup;
  const copy = {
    login: [tx("Hola de nuevo", "Welcome back"), tx("Ingresá con la cuenta de tu empresa.", "Sign in with your company account."), tx("Ingresar", "Sign in")],
    signup: inviteState === "checking"
      ? [tx("Buscando tu invitación", "Looking up your invitation"), tx("Un momento.", "One moment."), ""]
      : inviteState === "error"
      ? [tx("No pudimos abrir la invitación", "We could not open the invitation"), tx("Revisá la conexión y volvé a cargar la página.", "Check your connection and reload the page."), ""]
      : inviteState === "invalid"
      ? [tx("Esta invitación ya no sirve", "This invitation is no longer valid"), tx("Se usó o se canceló. Pedile una nueva al administrador de tu empresa.", "It was used or cancelled. Ask your company administrator for a new one."), ""]
      : restricted
      ? [tx("Tu cuenta la crea tu empresa", "Your company creates your account"), tx("El registro no es público. Pedile una invitación al administrador de tu empresa.", "Sign-up is not public. Ask your company administrator for an invitation."), ""]
      : [tx("Completá tu cuenta", "Complete your account"), tx(`Te invitaron a ${invitation?.company_name}. Faltan estos datos para entrar.`, `You were invited to ${invitation?.company_name}. Fill in these details to get in.`), tx("Crear mi cuenta", "Create my account")],
    forgot: [tx("Recuperá tu contraseña", "Recover your password"), tx("Te mandamos un email con un enlace para elegir una nueva.", "We will email you a link to choose a new one."), tx("Enviar enlace", "Send link")],
    reset: [tx("Elegí una contraseña nueva", "Choose a new password"), tx("Usá al menos 6 caracteres.", "Use at least 6 characters."), tx("Guardar e ingresar", "Save and sign in")],
  }[viewMode];
  const missing = 6 - password.length;
  const linkClass = "self-start rounded text-[15px] underline underline-offset-4 hover:text-landing-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-ink";

  return (
    <div className="flex min-h-[100dvh] flex-wrap">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col justify-between gap-12 px-4 py-7 sm:px-12">
        <header className="flex items-center justify-between">
          <Link to="/" aria-label={tx("ifsinrem, ir al inicio", "ifsinrem, go to home")} className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-landing-ink">
            <Brand />
          </Link>
          <div className="flex">
            <LanguageSelector />
            <AppThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[400px]">
          <Rise key={`${viewMode}-${resetSent}`} className="flex flex-col gap-6">
            {resetSent ? (
              <>
                <Mail className="h-[34px] w-[34px]" aria-hidden="true" />
                <div role="status" className="flex flex-col gap-3">
                  <h1 className="text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.05em] sm:text-[52px]">{tx("Revisá tu correo", "Check your email")}</h1>
                  <p className="break-words text-[17px] text-landing-soft">
                    {tx(`Si ${email} tiene una cuenta, el enlace llega en unos minutos.`, `If ${email} has an account, the link arrives in a few minutes.`)}
                  </p>
                </div>
                <Button size="lg" variant="outline" onClick={() => setResetSent(false)}>{tx("Usar otro email", "Use another email")}</Button>
                <button type="button" onClick={goToLogin} className={linkClass}>{tx("Volver a ingresar", "Back to sign in")}</button>
              </>
            ) : (
              <>
                <div className="mb-2 flex flex-col gap-3">
                  <h1 className="text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.05em] sm:text-[56px]">{copy[0]}</h1>
                  <p className="text-[17px] text-landing-soft">{copy[1]}</p>
                </div>

                {user && isInvitedSignup && (
                  <div className="flex flex-col gap-3 rounded-2xl bg-landing-stage p-5">
                    <Status kind="warn" className="whitespace-normal">{tx("Ya hay una sesión abierta", "There is already an open session")}</Status>
                    <p className="break-words text-[15px] text-landing-soft">
                      {tx(`Entraste como ${user.email}. Para usar la invitación de ${email}, cerrá esa sesión.`, `You are signed in as ${user.email}. To use the invitation for ${email}, sign out first.`)}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="self-start"
                      onClick={async () => {
                        await signOut();
                        toast.success(t('auth.toastLoggedOut'));
                      }}
                    >
                      {tx("Cerrar sesión", "Sign out")}
                    </Button>
                  </div>
                )}

                {restricted ? (
                  <Button size="lg" onClick={goToLogin}>{tx("Ya tengo cuenta", "I already have an account")}</Button>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                    {viewMode === "signup" && (
                      <Field label={tx("Nombre completo", "Full name")} htmlFor="name">
                        <Input id="name" autoComplete="name" placeholder={tx("Ej: Julia Sosa", "e.g. Jane Doe")} value={name} onChange={(e) => setName(e.target.value)} />
                      </Field>
                    )}
                    {viewMode !== "reset" && (
                      <Field label={viewMode === "signup" ? tx("Email de la invitación", "Invitation email") : tx("Email corporativo", "Work email")} htmlFor="email">
                        <Input
                          id="email"
                          type="email"
                          autoComplete="email"
                          placeholder={tx("ejemplo@constructora.com", "example@company.com")}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          readOnly={isInvitedSignup}
                          className={isInvitedSignup ? "bg-landing-stage" : undefined}
                        />
                      </Field>
                    )}
                    {viewMode !== "forgot" && (
                      <Field label={viewMode === "reset" ? tx("Contraseña nueva", "New password") : tx("Contraseña", "Password")} htmlFor="password">
                        <div className="relative">
                          <Input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            autoComplete={viewMode === "login" ? "current-password" : "new-password"}
                            placeholder={tx("Mínimo 6 caracteres", "At least 6 characters")}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="pr-12"
                          />
                          <IconButton
                            className="absolute right-0.5 top-1/2 -translate-y-1/2"
                            label={showPassword ? tx("Ocultar contraseña", "Hide password") : tx("Mostrar contraseña", "Show password")}
                            icon={showPassword ? EyeOff : Eye}
                            onClick={() => setShowPassword(!showPassword)}
                          />
                        </div>
                      </Field>
                    )}
                    {viewMode === "reset" && (
                      <div aria-live="polite" className="flex flex-col gap-2.5">
                        <Blocks total={6} on={Math.min(6, password.length)} columns={6} className="h-2" />
                        <p className="text-sm text-landing-muted">
                          {missing <= 0
                            ? tx("Ya alcanza el mínimo", "That is long enough")
                            : missing === 1
                              ? tx("Falta 1 carácter", "1 character to go")
                              : tx(`Faltan ${missing} caracteres`, `${missing} characters to go`)}
                        </p>
                      </div>
                    )}
                    <Button type="submit" size="lg" className="mt-1 w-full" disabled={isLoading}>
                      {isLoading ? tx("Un momento...", "One moment...") : copy[2]}
                    </Button>
                    {viewMode === "signup" && (
                      <p className="text-sm text-landing-muted">{tx("Al registrarte aceptás los términos de servicio.", "By signing up you accept the terms of service.")}</p>
                    )}
                  </form>
                )}

                {viewMode === "login" && (
                  <button type="button" onClick={() => setViewMode("forgot")} className={linkClass}>{tx("Olvidé mi contraseña", "I forgot my password")}</button>
                )}
                {(viewMode === "forgot" || viewMode === "reset") && (
                  <button type="button" onClick={goToLogin} className={linkClass}>{tx("Volver a ingresar", "Back to sign in")}</button>
                )}
                {viewMode === "signup" && isInvitedSignup && (
                  <button
                    type="button"
                    className={linkClass}
                    onClick={() => {
                      goToLogin();
                      setName("");
                      setInvitation(null);
                    }}
                  >
                    {tx("Ya tengo cuenta", "I already have an account")}
                  </button>
                )}
              </>
            )}
          </Rise>
        </main>

        <p className="text-sm text-landing-muted">{tx("Las cuentas las crea el administrador de tu empresa.", "Accounts are created by your company administrator.")}</p>
      </div>

      <div className="hidden min-w-0 flex-[1_1_520px] p-4 lg:block">
        <Rise delay={0.1} className="flex h-full flex-col items-center justify-between gap-12 rounded-[28px] bg-landing-stage px-12 py-14">
          <p className="max-w-[11em] self-start text-balance text-[44px] font-semibold leading-[1.04] tracking-[-0.05em]">
            {tx("Cada entrega, firmada y verificable.", "Every delivery, signed and verifiable.")}
          </p>
          <InkCard className="w-full max-w-[340px]">
            <div className="flex flex-col gap-1">
              <span className="text-sm text-[#B4BAB7]">{tx("Entrega de EPP", "PPE delivery")}</span>
              <span className="text-[23px] font-semibold tracking-[-0.03em]">Lucía Fernández</span>
            </div>
            <InkRow value={1}>{tx("Casco de seguridad", "Safety helmet")}</InkRow>
            <InkRow value={1}>{tx("Protector auditivo", "Hearing protection")}</InkRow>
            <div className="rounded-2xl bg-landing-card px-[18px] pb-3 pt-[18px]">
              <div className="border-b border-dashed border-landing-edge">
                <Signature drawn instant={!!reduceMotion} label={tx("Firma de ejemplo", "Sample signature")} className="text-landing-green" duration={2} />
              </div>
              <p className="pt-2 text-sm text-landing-muted">{tx("Firma del trabajador", "Worker's signature")}</p>
            </div>
            <p className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#62C999] font-medium text-[#09140F]">
              <Check className="h-[17px] w-[17px]" aria-hidden="true" />
              {tx("Entrega registrada", "Delivery recorded")}
            </p>
          </InkCard>
          <p className="self-start text-sm text-landing-muted">{tx("Datos de ejemplo.", "Sample data.")}</p>
        </Rise>
      </div>
    </div>
  );
};

export default Auth;
