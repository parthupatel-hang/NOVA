import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Camera,
  Check,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Mail,
  MailCheck,
  Mic,
  ShieldCheck,
  UserRound,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NovaCore } from "./NovaCore";
import {
  detectBiometrics,
  getLocalUser,
  getBiometricKinds,
  hasLocalSession,
  isReturningDevice,
  passwordRules,
  requestPasswordReset,
  requestRegistration,
  signInWithGoogle,
  signInWithPassword,
  updatePassword,
  type BiometricKind,
  type BiometricSupport,
} from "@/lib/nova-auth";
import { uploadAvatar } from "@/lib/nova-profile";

const accountStorageKey = (key: string) => `nova.account.${getLocalUser()?.id || "guest"}.${key}`;

type View =
  | "login"
  | "create"
  | "forgot"
  | "forgotSent"
  | "reset"
  | "checkEmail";

const steps = ["Identity", "Password", "Permissions", "Voice"];

export function AuthPortal({
  initialView = "login",
}: {
  initialView?: View;
}) {
  const navigate = useNavigate();
  const [boot, setBoot] = useState(initialView === "login");
  const [view, setView] = useState<View>(initialView);
  const [returning, setReturning] = useState(false);
  const [sentTo, setSentTo] = useState("");

  useEffect(() => {
    setReturning(isReturningDevice());

    const t = window.setTimeout(() => setBoot(false), 900);

    if (initialView === "login" && hasLocalSession()) {
      navigate({ to: "/nova" });
    }

    return () => window.clearTimeout(t);
  }, [initialView, navigate]);

  if (boot) {
    return (
      <main className="nova-environment grid h-dvh place-items-center overflow-hidden">
        <div className="text-center">
          <NovaCore state="PROCESSING" />
          <p className="mt-10 font-mono text-xs uppercase tracking-[.34em] text-primary">
            NOVA SYSTEM BOOT
          </p>
          <div className="mx-auto mt-4 h-px w-56 overflow-hidden bg-border">
            <div className="boot-line h-full bg-primary" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="nova-environment auth-viewport flex h-dvh flex-col overflow-hidden p-3 sm:p-6">
      <header className="relative z-10 mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between">
        <button className="brand-lockup" onClick={() => setView("login")}>
          <span className="brand-glyph">N</span>
          <span>
            <b>NOVA</b>
            <small>Your Personal AI System</small>
          </span>
        </button>

        <div className="hidden items-center gap-2 font-mono text-[10px] text-primary sm:flex">
          <span className="status-dot" /> ENCRYPTED CONNECTION
        </div>
      </header>

      <div className="relative z-10 mx-auto grid min-h-0 w-full max-w-6xl flex-1 items-center gap-8 py-2 lg:grid-cols-[1fr_460px]">
        <section className="hidden min-h-0 flex-col items-center justify-center lg:flex">
          <NovaCore state="IDLE" />
        </section>

        <section className="glass-panel relative max-h-full min-h-0 overflow-y-auto p-5 sm:p-7">
          {view !== "login" && view !== "reset" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setView("login")}
              className="mb-3"
            >
              <ArrowLeft /> Back to sign in
            </Button>
          )}

          {view === "login" && (
            <LoginForm
              returning={returning}
              setView={setView}
              onSuccess={() => navigate({ to: "/nova" })}
            />
          )}

          {view === "create" && (
            <CreateWizard
              onCreated={(email) => {
                setSentTo(email);
                setView("checkEmail");
              }}
            />
          )}

          {view === "forgot" && (
            <ForgotForm
              onSent={(email) => {
                setSentTo(email);
                setView("forgotSent");
              }}
            />
          )}

          {view === "forgotSent" && (
            <Notice
              icon={<MailCheck />}
              title="Check your inbox"
              text={`If an account exists for ${sentTo}, a secure password reset link is on its way.`}
            />
          )}

          {view === "checkEmail" && (
            <Notice
              icon={<MailCheck />}
              title="Account ready"
              text={`Verification was completed for ${sentTo}. Sign in to enter NOVA.`}
            />
          )}

          {view === "reset" && (
            <ResetForm onDone={() => navigate({ to: "/nova" })} />
          )}
        </section>
      </div>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl shrink-0 justify-between font-mono text-[9px] text-muted-foreground">
        <span>NOVA // SECURE ACCESS</span>
        <span>NOVA OS 4.2.6</span>
      </footer>
    </main>
  );
}

function ErrorLine({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="warning-text">
      <AlertTriangle /> {text}
    </p>
  ) : null;
}

function LoginForm({
  returning,
  setView,
  onSuccess,
}: {
  returning: boolean;
  setView: (v: View) => void;
  onSuccess: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [bio, setBio] = useState<BiometricSupport>("checking");
  const [kinds, setKinds] = useState<BiometricKind[]>([]);
  const [bioNote, setBioNote] = useState("");
  const [bioOpen, setBioOpen] = useState(false);
  const [selectedBio, setSelectedBio] = useState<BiometricKind[]>([]);
  const [bioSaved, setBioSaved] = useState(false);

  useEffect(() => {
    detectBiometrics().then(setBio);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      return setError("Enter your email and password.");
    }

    setBusy(true);

    const r = await signInWithPassword(
      email,
      password,
      remember,
    );

    setBusy(false);

    if (r.ok) {
      onSuccess();
    } else {
      setError(r.error);
    }
  };

  const openBiometrics = async () => {
    setBioNote("");
    setBioSaved(false);

    const available = await getBiometricKinds();

    setKinds(available);

    // FIX: avoid BiometricKind | undefined caused by noUncheckedIndexedAccess.
    setSelectedBio(
      available.length === 1 ? available.slice(0, 1) : [],
    );

    setBioOpen(true);
  };

  const toggleBio = (kind: BiometricKind) => {
    setSelectedBio((current) =>
      current.includes(kind)
        ? current.filter((x) => x !== kind)
        : [...current, kind],
    );
  };

  const enableBiometrics = async () => {
    if (selectedBio.length === 0) {
      setBioNote("Select at least one biometric method.");
      return;
    }

    localStorage.setItem(
      accountStorageKey("biometricPreference"),
      JSON.stringify({
        methods: selectedBio,
        enabled: true,
        updatedAt: new Date().toISOString(),
      }),
    );

    setBioSaved(true);

    setBioNote(
      "Biometrics turned on for this device. Secure credential verification will use NOVA WebAuthn/backend integration when connected.",
    );
  };

  const google = async () => {
    const r = await signInWithGoogle(remember);

    if (!r.ok) {
      setError(r.error);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="mb-5">
        <p className="hud-label">IDENTITY GATEWAY</p>

        <h1 className="mt-2 text-3xl font-semibold">
          {returning ? "Welcome back." : "Welcome to NOVA."}
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          {returning
            ? "Sign in to continue to your command center."
            : "Sign in or create an account to begin."}
        </p>
      </div>

      <div className="space-y-3">
        <label className="field-label">
          EMAIL
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </label>

        <label className="field-label">
          PASSWORD
          <PasswordField
            value={password}
            onChange={setPassword}
            show={show}
            toggle={() => setShow(!show)}
            label="Password"
            autoComplete="current-password"
            onKeyUp={(e) =>
              setCaps(e.getModifierState("CapsLock"))
            }
          />
        </label>

        {caps && (
          <p className="warning-text">
            <AlertTriangle /> Caps Lock is on
          </p>
        )}

        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2">
            <Checkbox
              checked={remember}
              onCheckedChange={(v) => setRemember(v === true)}
            />
            Remember this device
          </label>

          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => setView("forgot")}
          >
            Forgot password?
          </button>
        </div>

        <ErrorLine text={error} />

        <Button
          type="submit"
          className="h-11 w-full"
          disabled={busy}
        >
          {busy ? (
            <>
              <span className="spinner" />
              SIGNING IN
            </>
          ) : (
            <>
              ENTER NOVA <ArrowRight />
            </>
          )}
        </Button>

        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          OR
          <span className="h-px flex-1 bg-border" />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            onClick={openBiometrics}
            disabled={bio === "checking"}
          >
            <Fingerprint /> Biometrics
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={google}
          >
            <ShieldCheck /> Continue with Google
          </Button>
        </div>

        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => setView("create")}
        >
          Create a new account
        </Button>

        {bioOpen && (
          <BiometricPanel
            kinds={kinds}
            selected={selectedBio}
            saved={bioSaved}
            note={bioNote}
            onToggle={toggleBio}
            onEnable={enableBiometrics}
            onClose={() => setBioOpen(false)}
          />
        )}
      </div>
    </form>
  );
}

function BiometricPanel({
  kinds,
  selected,
  saved,
  note,
  onToggle,
  onEnable,
  onClose,
}: {
  kinds: BiometricKind[];
  selected: BiometricKind[];
  saved: boolean;
  note: string;
  onToggle: (kind: BiometricKind) => void;
  onEnable: () => void;
  onClose: () => void;
}) {
  const label = (kind: BiometricKind) =>
    kind === "face" ? "Face ID" : "Fingerprint";

  const icon = (kind: BiometricKind) =>
    kind === "face" ? <Video /> : <Fingerprint />;

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-title"
    >
      <div className="glass-panel w-full max-w-md p-6 shadow-2xl">
        <div className="flow-icon">
          <Fingerprint />
        </div>

        <p className="hud-label mt-5">DEVICE BIOMETRICS</p>

        <h2
          id="biometric-title"
          className="mt-1 text-2xl font-semibold"
        >
          Choose your biometrics
        </h2>

        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          NOVA detected the biometric methods exposed by this
          device. Select the method you want to use.
        </p>

        {kinds.length === 0 ? (
          <div className="mt-5 info-row">
            <AlertTriangle />

            <div>
              <b>No biometric method detected</b>
              <span>
                Check your device security settings or connect
                NOVA WebAuthn support.
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-2">
            {kinds.map((kind) => (
              <button
                type="button"
                key={kind}
                onClick={() => onToggle(kind)}
                className={`choice-row ${
                  selected.includes(kind)
                    ? "border-primary bg-accent"
                    : ""
                }`}
              >
                {icon(kind)}

                <span className="flex-1 text-left">
                  <b>{label(kind)}</b>
                  <small>Available on this device</small>
                </span>

                <span
                  className={`nova-switch ${
                    selected.includes(kind) ? "is-on" : ""
                  }`}
                >
                  <i />
                </span>
              </button>
            ))}
          </div>
        )}

        {saved && (
          <div className="success-message mt-4">
            <Check /> Biometrics turned on successfully.
          </div>
        )}

        {note && (
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {note}
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="button"
            className="flex-1"
            onClick={onEnable}
            disabled={
              kinds.length === 0 ||
              selected.length === 0 ||
              saved
            }
          >
            {saved ? "Enabled" : "Turn on biometrics"}
            <Check />
          </Button>
        </div>
      </div>
    </div>
  );
}

function PasswordField({
  value,
  onChange,
  show,
  toggle,
  label,
  onKeyUp,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  toggle: () => void;
  label: string;
  onKeyUp?: (e: React.KeyboardEvent) => void;
  autoComplete?: string;
}) {
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyUp={onKeyUp}
        placeholder={label}
        aria-label={label}
        autoComplete={autoComplete}
        className="pr-12"
      />

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={toggle}
        className="absolute right-1 top-1/2 -translate-y-1/2"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}

function Notice({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="py-4">
      <div className="flow-icon">{icon}</div>

      <h1 className="mt-6 text-3xl font-semibold">
        {title}
      </h1>

      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        {text}
      </p>
    </div>
  );
}

function ForgotForm({
  onSent,
}: {
  onSent: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return setError("Enter a valid email.");
    }

    setBusy(true);

    const r = await requestPasswordReset(email);

    setBusy(false);

    if (r.ok) {
      onSent(email);
    } else {
      setError(r.error);
    }
  };

  return (
    <form onSubmit={submit} className="py-2">
      <div className="flow-icon">
        <Mail />
      </div>

      <h1 className="mt-6 text-3xl font-semibold">
        Recover access
      </h1>

      <p className="mt-2 mb-5 text-sm text-muted-foreground">
        Enter your account email and we’ll send a secure reset
        link.
      </p>

      <div className="space-y-3">
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />

        <ErrorLine text={error} />

        <Button
          type="submit"
          className="h-11 w-full"
          disabled={busy}
        >
          {busy ? "Sending…" : "Send reset link"}
          <ArrowRight />
        </Button>
      </div>
    </form>
  );
}

function ResetForm({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const valid =
    passwordRules.every((r) => r.test(pw)) &&
    pw === confirm;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    setBusy(true);

    const r = await updatePassword(pw);

    setBusy(false);

    if (r.ok) {
      onDone();
    } else {
      setError(r.error);
    }
  };

  return (
    <form onSubmit={submit} className="py-2">
      <div className="flow-icon">
        <KeyRound />
      </div>

      <h1 className="mt-6 text-3xl font-semibold">
        Set a new password
      </h1>

      <div className="space-y-3 mt-5">
        <PasswordField
          value={pw}
          onChange={setPw}
          show={show}
          toggle={() => setShow(!show)}
          label="New password"
        />

        <PasswordField
          value={confirm}
          onChange={setConfirm}
          show={show}
          toggle={() => setShow(!show)}
          label="Confirm password"
        />

        <Rules pw={pw} />

        {confirm && pw !== confirm && (
          <ErrorLine text="Passwords don’t match" />
        )}

        <ErrorLine text={error} />

        <Button
          type="submit"
          className="h-11 w-full"
          disabled={!valid || busy}
        >
          {busy ? "Updating…" : "Update password"}
          <ArrowRight />
        </Button>
      </div>
    </form>
  );
}

function Rules({ pw }: { pw: string }) {
  const n = passwordRules.filter((r) => r.test(pw)).length;

  return (
    <>
      <div className="strength-meter">
        <i style={{ width: `${n * 20}%` }} />
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        {passwordRules.map((r) => (
          <span
            className={
              r.test(pw) ? "check-ok" : "check-wait"
            }
            key={r.label}
          >
            <Check />
            {r.label}
          </span>
        ))}
      </div>
    </>
  );
}

function CreateWizard({
  onCreated,
}: {
  onCreated: (email: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [contact, setContact] = useState("");
  const [contactType, setContactType] = useState<
    "email" | "phone"
  >("email");

  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [perm, setPerm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [otp, setOtp] = useState("");
  const [registrationId, setRegistrationId] = useState("");
  const [sentCode, setSentCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [voiceDone, setVoiceDone] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(
    null,
  );

  const identityOk =
    fullName.trim().length > 1 &&
    /^[a-z0-9_]{3,24}$/i.test(username) &&
    ((contactType === "email" &&
      /^\S+@\S+\.\S+$/.test(contact)) ||
      (contactType === "phone" &&
        /^\+?[0-9\s-]{8,18}$/.test(contact)));

  const pwOk =
    passwordRules.every((r) => r.test(pw)) &&
    pw === confirm;

  const canNext =
    step === 0
      ? identityOk && verified
      : step === 1
        ? pwOk
        : step === 3
          ? voiceDone
          : true;

  const ask = async (
    name: "Microphone" | "Camera" | "Notifications",
  ) => {
    try {
      if (name === "Notifications") {
        const r = await Notification.requestPermission();

        setPerm((p) => ({
          ...p,
          [name]: r,
        }));

        return;
      }

      const s =
        await navigator.mediaDevices.getUserMedia(
          name === "Microphone"
            ? { audio: true }
            : { video: true },
        );

      s.getTracks().forEach((t) => t.stop());

      setPerm((p) => ({
        ...p,
        [name]: "granted",
      }));
    } catch {
      setPerm((p) => ({
        ...p,
        [name]: "denied",
      }));
    }
  };

  const sendCode = async () => {
    if (!identityOk) {
      setError("Enter your name, username and valid contact details first.");
      return;
    }

    setError("");
    setBusy(true);
    setVerified(false);
    setOtp("");
    setSentCode("");
    setRegistrationId("");

    try {
      const result = await requestRegistration({
        ...(contactType === "email" ? { email: contact.trim().toLowerCase() } : {}),
        ...(contactType === "phone" ? { phone: contact.trim() } : {}),
        password: "NOVA_PENDING_REGISTRATION",
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
      });

      setRegistrationId(result.registration_id);
      setSentCode(result.dev_otp ?? "sent");
      setError(
        result.dev_otp
          ? "Development OTP is available in the NOVA backend terminal."
          : `Verification code sent to your ${contactType}.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    if (!registrationId || otp.length !== 6) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    setError("");
    setBusy(true);

    try {
      const response = await fetch(
        `${import.meta.env['VITE_NOVA_API_URL'] ?? "http://127.0.0.1:8000"}/api/v1/auth/register/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ registration_id: registrationId, code: otp }),
        },
      );

      const data = (await response.json()) as {
        verified?: boolean;
        detail?: string | Array<{ msg?: string }>;
      };

      if (!response.ok || data.verified !== true) {
        const detail =
          typeof data.detail === "string"
            ? data.detail
            : Array.isArray(data.detail)
              ? data.detail.map((item) => item.msg ?? "Invalid verification request.").join(", ")
              : "Verification code is incorrect or expired.";
        setError(detail);
        return;
      }

      setVerified(true);
      setError("");
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setError("");

    if (!verified || !registrationId) {
      setError("Verify your contact before creating the account.");
      return;
    }

    setBusy(true);

    try {
      const response = await fetch(
        `${import.meta.env['VITE_NOVA_API_URL'] ?? "http://127.0.0.1:8000"}/api/v1/auth/register/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            registration_id: registrationId,
            password: pw,
          }),
        },
      );

      const data = (await response.json()) as {
        user?: {
          id: string;
          email: string;
          phone?: string | null;
          full_name: string;
          username: string;
          verified: boolean;
        };
        access_token?: string;
        refresh_token?: string;
        token_type?: string;
        expires_in?: number;
        detail?: string | Array<{ msg?: string }>;
      };

      if (!response.ok || !data.user || !data.access_token || !data.refresh_token) {
        const detail =
          typeof data.detail === "string"
            ? data.detail
            : Array.isArray(data.detail)
              ? data.detail.map((item) => item.msg ?? "Invalid request.").join(", ")
              : "Account creation could not be completed.";
        setError(detail);
        return;
      }

      localStorage.setItem("nova.accessToken", data.access_token);
      localStorage.setItem("nova.refreshToken", data.refresh_token);
      localStorage.setItem("nova.localUser", JSON.stringify({
        id: data.user.id,
        email: data.user.email,
        phone: data.user.phone ?? undefined,
        fullName: data.user.full_name,
        username: data.user.username,
        verified: data.user.verified,
      }));
      localStorage.setItem("nova.returning", "1");
      localStorage.setItem("nova.session", "1");
      sessionStorage.setItem("nova.alive", "1");

      if (avatarFile) {
        await uploadAvatar(avatarFile);
      }

      onCreated(data.user.email);
    } catch {
      setError("NOVA backend could not be reached. Make sure the backend is running.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="hud-label">
        CREATE ACCOUNT // STEP {step + 1} OF {steps.length}
      </p>

      <h1 className="mt-1 text-2xl font-semibold">
        Create your NOVA identity
      </h1>

      <div className="stepper my-4">
        {steps.map((s, i) => (
          <div
            key={s}
            className={i <= step ? "active" : ""}
          >
            <span>{i < step ? <Check /> : i + 1}</span>
            <small>{s}</small>
          </div>
        ))}
      </div>

      <div className="animate-fade-in" key={step}>
        {step === 0 && (
          <div className="space-y-3">
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
            />

            <Input
              value={username}
              onChange={(e) =>
                setUsername(
                  e.target.value.replace(/\s/g, ""),
                )
              }
              placeholder="Username (3–24 letters, numbers, _)"
            />

            <div className="grid grid-cols-[115px_1fr] gap-2">
              <select
                value={contactType}
                onChange={(e) => {
                  setContactType(
                    e.target.value as "email" | "phone",
                  );
                  setVerified(false);
                  setSentCode("");
                }}
              >
                <option value="email">Email</option>
                <option value="phone">Phone</option>
              </select>

              <Input
                value={contact}
                onChange={(e) =>
                  setContact(e.target.value)
                }
                type={
                  contactType === "email"
                    ? "email"
                    : "tel"
                }
                placeholder={
                  contactType === "email"
                    ? "you@example.com"
                    : "+91 98765 43210"
                }
              />
            </div>

            <div className="info-row">
              <Mail />

              <div>
                <b>
                  {verified
                    ? "Contact verified"
                    : "Verify your contact"}
                </b>

                <span>
                  {verified
                    ? "Ready for account creation"
                    : `A one-time code is required for this ${contactType}.`}
                </span>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={sendCode}
              >
                {sentCode ? "Resend code" : "Send code"}
              </Button>
            </div>

            {sentCode && (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Input
                  value={otp}
                  onChange={(e) =>
                    setOtp(
                      e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 6),
                    )
                  }
                  placeholder="6-digit verification code"
                  inputMode="numeric"
                />

                <Button
                  onClick={verifyCode}
                  disabled={otp.length !== 6 || busy || !registrationId}
                >
                  {busy ? "Verifying…" : "Verify"}
                </Button>
              </div>
            )}

            {sentCode && (
              <p className="text-[10px] text-muted-foreground">
                {sentCode === "sent"
                  ? `A verification code was sent to your ${contactType}.`
                  : "Development OTP delivery is active. Check the NOVA backend terminal for the code."}
              </p>
            )}

            <AvatarCrop
              avatar={avatar}
              onChange={(data, file) => {
                setAvatar(data);
                setAvatarFile(file);
              }}
            />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <PasswordField
              value={pw}
              onChange={setPw}
              show={show}
              toggle={() => setShow(!show)}
              label="Create password"
            />

            <PasswordField
              value={confirm}
              onChange={setConfirm}
              show={show}
              toggle={() => setShow(!show)}
              label="Confirm password"
            />

            <Rules pw={pw} />

            {confirm && pw !== confirm && (
              <ErrorLine text="Passwords don’t match — you cannot continue." />
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2">
            <p className="mb-2 text-xs leading-5 text-muted-foreground">
              Your browser will ask for each permission. You can
              change these any time.
            </p>

            {(
              [
                ["Microphone", Mic],
                ["Camera", Camera],
                ["Notifications", Bell],
              ] as const
            ).map(([name, Icon]) => (
              <div key={name} className="info-row">
                <Icon />

                <div>
                  <b>{name}</b>
                  <span>
                    {perm[name] === "granted"
                      ? "Allowed"
                      : perm[name] === "denied"
                        ? "Blocked"
                        : "Not requested yet"}
                  </span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => ask(name)}
                  disabled={perm[name] === "granted"}
                >
                  {perm[name] === "granted"
                    ? "Allowed"
                    : "Allow"}
                </Button>
              </div>
            ))}
          </div>
        )}

        {step === 3 && (
          <VoiceEnrollment
            onComplete={() => setVoiceDone(true)}
          />
        )}
      </div>

      <ErrorLine text={error} />

      <div className="mt-5 flex justify-between">
        <Button
          variant="ghost"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          <ArrowLeft />
          Previous
        </Button>

        {step < steps.length - 1 ? (
          <Button
            onClick={() => setStep(step + 1)}
            disabled={!canNext}
          >
            Continue
            <ArrowRight />
          </Button>
        ) : (
          <Button onClick={finish} disabled={busy}>
            {busy ? "Creating…" : "Create account"}
            <ArrowRight />
          </Button>
        )}
      </div>
    </>
  );
}

function AvatarCrop({
  avatar,
  onChange,
}: {
  avatar: string | null;
  onChange: (data: string, file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);

  const load = (file: File) => {
    if (!file.type.startsWith("image/")) return;

    const r = new FileReader();

    r.onload = () => setRaw(String(r.result));
    r.readAsDataURL(file);
  };

  const save = () => {
    if (!raw) return;

    const img = new Image();

    img.onload = () => {
      const size = 512;
      const c = document.createElement("canvas");

      c.width = size;
      c.height = size;

      const ctx = c.getContext("2d")!;

      const scale =
        Math.max(
          size / img.width,
          size / img.height,
        ) * zoom;

      const w = img.width * scale;
      const h = img.height * scale;

      const dx = (size - w) * (x / 100);
      const dy = (size - h) * (y / 100);

      ctx.drawImage(img, dx, dy, w, h);

      c.toBlob(
        (blob) => {
          if (!blob) return;

          const file = new File(
            [blob],
            "nova-avatar.jpg",
            {
              type: "image/jpeg",
            },
          );

          onChange(
            c.toDataURL("image/jpeg", 0.9),
            file,
          );

          setRaw(null);
        },
        "image/jpeg",
        0.9,
      );
    };

    img.src = raw;
  };

  return (
    <div className="avatar-upload-block">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) =>
          e.target.files?.[0] &&
          load(e.target.files[0])
        }
      />

      <button
        type="button"
        className="avatar-upload"
        onClick={() => input.current?.click()}
      >
        <span className="profile-avatar">
          {avatar ? (
            <img src={avatar} alt="Avatar" />
          ) : (
            <UserRound />
          )}
        </span>

        <span>
          <b>
            {avatar
              ? "Change profile photo"
              : "Upload avatar"}
          </b>
          <small>
            Choose, crop and save your photo
          </small>
        </span>

        <ArrowRight />
      </button>

      {raw && (
        <div className="crop-box">
          <div
            className="crop-preview"
            style={{
              backgroundImage: `url(${raw})`,
              backgroundSize: `${zoom * 100}%`,
              backgroundPosition: `${x}% ${y}%`,
            }}
          />

          <label className="field-label">
            ZOOM
            <input
              type="range"
              min="1"
              max="3"
              step=".05"
              value={zoom}
              onChange={(e) =>
                setZoom(+e.target.value)
              }
            />
          </label>

          <label className="field-label">
            HORIZONTAL
            <input
              type="range"
              min="0"
              max="100"
              value={x}
              onChange={(e) =>
                setX(+e.target.value)
              }
            />
          </label>

          <label className="field-label">
            VERTICAL
            <input
              type="range"
              min="0"
              max="100"
              value={y}
              onChange={(e) =>
                setY(+e.target.value)
              }
            />
          </label>

          <Button type="button" onClick={save}>
            Confirm crop
          </Button>
        </div>
      )}
    </div>
  );
}

const PHRASES = [
  "Hello NOVA, remember my voice.",
  "NOVA, this is my trusted voice.",
  "Please recognize me when I speak.",
  "I authorize NOVA to know my voice.",
  "NOVA, listen carefully to this sample.",
  "My voice is enrolled for secure interaction.",
];

function VoiceEnrollment({
  onComplete,
}: {
  onComplete: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [score, setScore] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [error, setError] = useState("");

  const recognition = useRef<any>(null);

  // FIX: explicitly guarantee a string for strict TypeScript.
  const phrase = PHRASES[index] ?? "";

  const words = useMemo(
    () =>
      phrase
        .replace(/[.,]/g, "")
        .split(/\s+/)
        .filter(Boolean),
    [phrase],
  );

  const normalized = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .filter(Boolean);

  const start = () => {
    setError("");

    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SR) {
      setError(
        "Speech recognition is not available in this browser. Use Chrome/Edge or connect NOVA's backend speech service.",
      );
      return;
    }

    const r = new SR();

    recognition.current = r;

    r.lang = "en-US";
    r.continuous = false;
    r.interimResults = true;

    r.onresult = (e: any) => {
      let t = "";

      for (
        let i = e.resultIndex;
        i < e.results.length;
        i++
      ) {
        t += e.results[i][0].transcript + " ";
      }

      setTranscript(t.trim());
    };

    r.onerror = () => {
      setRecording(false);

      setError(
        "Speech recognition could not understand the sample. Please try again.",
      );
    };

    r.onend = () => {
      setRecording(false);
      finishSample(tText(r));
    };

    setRecording(true);
    setTranscript("");

    r.start();
  };

  const tText = (r: any) => {
    try {
      let t = "";

      for (let i = 0; i < r?.results?.length; i++) {
        t +=
          r.results[i][0].transcript + " ";
      }

      return t.trim() || transcript;
    } catch {
      return transcript;
    }
  };

  const finishSample = (text: string) => {
    const got = normalized(text);
    const target = normalized(phrase);

    const matched = target.reduce(
      (n, w, i) => n + (got[i] === w ? 1 : 0),
      0,
    );

    const red = target.length - matched;

    const pct =
      target.length > 0
        ? Math.round(
            (matched / target.length) * 100,
          )
        : 0;

    setScore(pct);

    if (red > 2) {
      setError(
        `Too many incorrect words (${red}). Read the complete example again.`,
      );
      setTranscript("");
      return;
    }

    const next = [...scores, pct];

    setScores(next);

    if (index < PHRASES.length - 1) {
      setTimeout(() => {
        setIndex(index + 1);
        setTranscript("");
        setScore(0);
        setError("");
      }, 900);
    } else {
      localStorage.setItem(
        accountStorageKey("voiceEnrollment"),
        JSON.stringify({
          samples: next,
          adaptation: Math.round(
            next.reduce((a, b) => a + b, 0) /
              next.length,
          ),
          enrolledAt: new Date().toISOString(),
        }),
      );

      onComplete();
    }
  };

  useEffect(
    () => () => recognition.current?.abort(),
    [],
  );

  const got = normalized(transcript);

  return (
    <div className="voice-enrollment">
      <div className="text-center">
        <NovaCore
          size="sm"
          state={recording ? "LISTENING" : "IDLE"}
        />

        <h2 className="mt-3 font-semibold">
          Trusted Speaker Voice Enrollment
        </h2>

        <p className="mt-1 text-xs text-muted-foreground">
          Sample {index + 1} of {PHRASES.length} · Each sample
          uses a different phrase.
        </p>
      </div>

      <div className="voice-phrase">
        {words.map((w, i) => (
          <span
            key={`${w}-${i}`}
            className={
              got[i] === w.toLowerCase()
                ? "word-good"
                : got[i]
                  ? "word-bad"
                  : ""
            }
          >
            {w}
          </span>
        ))}
      </div>

      <div className="text-center">
        <p className="text-xs text-muted-foreground">
          Read the sentence exactly as shown.
        </p>

        <Button
          onClick={
            recording
              ? () => recognition.current?.stop()
              : start
          }
        >
          <Mic />
          {recording
            ? "Finish sample"
            : "Record sample"}
        </Button>
      </div>

      {transcript && (
        <p className="text-center text-xs text-muted-foreground">
          Heard: “{transcript}”
        </p>
      )}

      {score > 0 && (
        <div className="text-center">
          <div className="text-2xl font-semibold text-primary">
            {score}%
          </div>

          <small className="text-muted-foreground">
            sample match
          </small>
        </div>
      )}

      {error && <ErrorLine text={error} />}

      <div className="strength-meter">
        <i
          style={{
            width: `${
              Math.round(
                ((scores.length +
                  (score > 0 ? 1 : 0)) /
                  PHRASES.length) *
                  100,
              )
            }%`,
          }}
        />
      </div>

      <p className="text-center text-[10px] text-muted-foreground">
        After all 6 samples NOVA calculates a local enrollment
        adaptation percentage. Real speaker embeddings require
        the NOVA voice backend.
      </p>
    </div>
  );
}