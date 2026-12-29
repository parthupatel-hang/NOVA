const API_BASE =
  (import.meta.env["VITE_NOVA_API_URL"] as string | undefined)?.replace(
    /\/$/,
    "",
  ) || "http://127.0.0.1:8000";

const API_PREFIX = "/api/v1";

const RETURNING_KEY = "nova.returning";
const SESSION_KEY = "nova.session";
const USER_KEY = "nova.localUser";
const ALIVE_KEY = "nova.alive";
const REMEMBER_KEY = "nova.remember";
const ACCESS_TOKEN_KEY = "nova.accessToken";
const REFRESH_TOKEN_KEY = "nova.refreshToken";

type StoredUser = {
  id: string;
  email: string;
  phone?: string;
  password?: string;
  fullName: string;
  username: string;
  createdAt?: string;
  verified: boolean;
};

export type AuthResult =
  | { ok: true }
  | { ok: false; error: string };

export type BiometricKind = "fingerprint" | "face" | "platform";

const readUser = (): StoredUser | null => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
};

const writeUser = (user: StoredUser) => {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

function storeTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

function apiUrl(path: string) {
  return `${API_BASE}${API_PREFIX}${path}`;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const accessToken = getAccessToken();

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(apiUrl(path), {
    ...options,
    headers,
  });

  if (response.status === 401 && retry && getRefreshToken()) {
    const refreshed = await refreshAuthentication();

    if (refreshed.ok) {
      return apiRequest<T>(path, options, false);
    }
  }

  const contentType = response.headers.get("content-type") || "";

  let payload: unknown = null;

  try {
    payload = contentType.includes("application/json")
      ? await response.json()
      : await response.text();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;

    if (typeof payload === "string" && payload.trim()) {
      message = payload;
    } else if (
      payload &&
      typeof payload === "object" &&
      "detail" in payload &&
      typeof payload.detail === "string"
    ) {
      message = payload.detail;
    }

    throw new Error(friendly(message));
  }

  return payload as T;
}

function friendly(msg: string) {
  if (/invalid login|email or password/i.test(msg)) {
    return "Email or password is incorrect.";
  }

  if (/already registered|already exists/i.test(msg)) {
    return "An account with this email or phone already exists.";
  }

  if (/verification code is incorrect/i.test(msg)) {
    return "The verification code is incorrect or expired.";
  }

  return msg;
}

export function isReturningDevice() {
  return (
    typeof window !== "undefined" &&
    localStorage.getItem(RETURNING_KEY) === "1"
  );
}

export function getLocalUser() {
  return readUser();
}

export function hasLocalSession() {
  // Authentication is valid only in the browser tab where the user signed in.
  // sessionStorage survives page refreshes, but a newly opened tab starts empty.
  // This forces login after closing/reopening NOVA without logging the user out
  // merely because they refreshed the current page.
  return (
    typeof window !== "undefined" &&
    localStorage.getItem(SESSION_KEY) === "1" &&
    sessionStorage.getItem(ALIVE_KEY) === "1"
  );
}

function markSignedIn(remember: boolean) {
  localStorage.setItem(RETURNING_KEY, "1");
  localStorage.setItem(SESSION_KEY, "1");
  localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0");
  sessionStorage.setItem(ALIVE_KEY, "1");
}

function saveUserFromApi(user: {
  id: string;
  email: string;
  phone?: string | null;
  full_name: string;
  username: string;
  verified: boolean;
}) {
  const existing = readUser();

  const stored: StoredUser = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    username: user.username,
    verified: user.verified,
    ...(user.phone ? { phone: user.phone } : {}),
    ...(existing?.password ? { password: existing.password } : {}),
    ...(existing?.createdAt ? { createdAt: existing.createdAt } : {}),
  };

  writeUser(stored);
  return stored;
}

export async function enforceDevicePolicy() {
  if (typeof window === "undefined") return;

  if (
    localStorage.getItem(REMEMBER_KEY) === "0" &&
    !sessionStorage.getItem(ALIVE_KEY)
  ) {
    localStorage.removeItem(SESSION_KEY);
  }

  sessionStorage.setItem(ALIVE_KEY, "1");
}

export async function signInWithPassword(
  email: string,
  password: string,
  remember: boolean,
): Promise<AuthResult> {
  try {
    const result = await apiRequest<{
      access_token: string;
      refresh_token: string;
      user: {
        id: string;
        email: string;
        phone?: string | null;
        full_name: string;
        username: string;
        verified: boolean;
      };
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        remember_device: remember,
        device_id: getDeviceId(),
      }),
    });

    storeTokens(result.access_token, result.refresh_token);
    saveUserFromApi(result.user);
    markSignedIn(remember);

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to sign in to NOVA.",
    };
  }
}

export async function requestRegistration(input: {
  email?: string;
  phone?: string;
  password: string;
  fullName: string;
  username: string;
}) {
  const body: Record<string, unknown> = {
    password: input.password,
    full_name: input.fullName.trim(),
    username: input.username.trim().toLowerCase(),
  };

  if (input.email?.trim()) {
    body["email"] = input.email.trim().toLowerCase();
  }

  if (input.phone?.trim()) {
    body["phone"] = input.phone.trim();
  }

  try {
    return await apiRequest<{
      registration_id: string;
      verification_required: boolean;
      delivery_target: string;
      dev_otp?: string | null;
    }>("/auth/register/request", {
      method: "POST",
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? error.message
        : "Unable to start registration.",
    );
  }
}

export async function verifyRegistration(
  registrationId: string,
  code: string,
) {
  try {
    const result = await apiRequest<{
      user: {
        id: string;
        email: string;
        phone?: string | null;
        full_name: string;
        username: string;
        verified: boolean;
      };
      access_token: string;
      refresh_token: string;
      token_type: string;
      expires_in: number;
    }>("/auth/register/verify", {
      method: "POST",
      body: JSON.stringify({
        registration_id: registrationId,
        code,
      }),
    });

    storeTokens(result.access_token, result.refresh_token);
    saveUserFromApi(result.user);
    markSignedIn(true);

    return result;
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? error.message
        : "Unable to verify registration.",
    );
  }
}

export async function signUp(input: {
  email?: string;
  phone?: string;
  password: string;
  fullName: string;
  username: string;
}): Promise<AuthResult> {
  try {
    const result = await requestRegistration(input);

    if (result.dev_otp) {
      localStorage.setItem("nova.devRegistrationOtp", result.dev_otp);
    }

    localStorage.setItem(
      "nova.registrationId",
      result.registration_id,
    );

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to create your NOVA account.",
    };
  }
}

export async function getCurrentUser() {
  try {
    const result = await apiRequest<{
      id: string;
      email: string;
      phone?: string | null;
      full_name: string;
      username: string;
      verified: boolean;
    }>("/auth/me");

    saveUserFromApi(result);

    return result;
  } catch {
    return null;
  }
}

export async function refreshAuthentication(): Promise<AuthResult> {
  const refreshToken = getRefreshToken();

  if (!refreshToken) {
    return {
      ok: false,
      error: "No refresh session is available.",
    };
  }

  try {
    const result = await apiRequest<{
      access_token: string;
      refresh_token: string;
      user: {
        id: string;
        email: string;
        phone?: string | null;
        full_name: string;
        username: string;
        verified: boolean;
      };
    }>(
      "/auth/refresh",
      {
        method: "POST",
        body: JSON.stringify({
          refresh_token: refreshToken,
        }),
      },
      false,
    );

    storeTokens(result.access_token, result.refresh_token);
    saveUserFromApi(result.user);
    markSignedIn(true);

    return { ok: true };
  } catch (error) {
    clearTokens();
    localStorage.removeItem(SESSION_KEY);

    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Your NOVA session has expired.",
    };
  }
}

export async function signOut() {
  const refreshToken = getRefreshToken();

  if (refreshToken) {
    try {
      await apiRequest(
        "/auth/logout",
        {
          method: "POST",
          body: JSON.stringify({
            refresh_token: refreshToken,
          }),
        },
        false,
      );
    } catch {
      // Local sign-out still proceeds if the backend is unavailable.
    }
  }

  clearTokens();
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(ALIVE_KEY);
}

export async function requestPasswordReset(
  _email: string,
): Promise<AuthResult> {
  return {
    ok: false,
    error:
      "Password reset will be connected after the backend reset flow is implemented.",
  };
}

export async function updatePassword(
  _password: string,
): Promise<AuthResult> {
  return {
    ok: false,
    error:
      "Password reset will be connected after the backend reset flow is implemented.",
  };
}

export async function verifyCurrentPassword(password: string): Promise<AuthResult> {
  const refreshToken = getRefreshToken();

  if (!refreshToken) {
    return { ok: false, error: "Your NOVA session has expired." };
  }

  try {
    await apiRequest<{ verified: boolean }>(
      "/auth/verify-password",
      {
        method: "POST",
        body: JSON.stringify({
          refresh_token: refreshToken,
          password,
        }),
      },
      false,
    );

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Password is incorrect.",
    };
  }
}

function getDeviceId() {
  const key = "nova.deviceId";

  let id = localStorage.getItem(key);

  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }

  return id;
}

export type BiometricSupport =
  | "available"
  | "unavailable"
  | "checking";

export async function detectBiometrics(): Promise<BiometricSupport> {
  try {
    const PKC = (
      window as typeof window & {
        PublicKeyCredential?: {
          isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
        };
      }
    ).PublicKeyCredential;

    if (!PKC?.isUserVerifyingPlatformAuthenticatorAvailable) {
      return "unavailable";
    }

    return (
      (await PKC.isUserVerifyingPlatformAuthenticatorAvailable())
        ? "available"
        : "unavailable"
    );
  } catch {
    return "unavailable";
  }
}

export async function getBiometricKinds(): Promise<BiometricKind[]> {
  const result: BiometricKind[] = [];

  const platformAvailable =
    (await detectBiometrics()) === "available";

  const isMobile =
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  let cameraAvailable = false;

  if (
    typeof navigator !== "undefined" &&
    navigator.mediaDevices?.enumerateDevices
  ) {
    try {
      const devices =
        await navigator.mediaDevices.enumerateDevices();

      cameraAvailable = devices.some(
        (device) => device.kind === "videoinput",
      );
    } catch {
      // Camera capability may remain hidden until permission is granted.
    }
  }

  if (isMobile) {
    if (platformAvailable) {
      result.push("fingerprint");
    }

    if (cameraAvailable) {
      result.push("face");
    }
  } else if (cameraAvailable) {
    result.push("face");
  } else if (platformAvailable) {
    result.push("fingerprint");
  }

  return result;
}

export async function authenticateWithBiometric(): Promise<AuthResult> {
  try {
    const PKC = (
      window as typeof window & {
        PublicKeyCredential?: {
          isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
        };
      }
    ).PublicKeyCredential;

    if (!PKC || !navigator.credentials) {
      return {
        ok: false,
        error:
          "Biometric authentication is not available on this device.",
      };
    }

    const supported =
      await PKC.isUserVerifyingPlatformAuthenticatorAvailable?.();

    if (!supported) {
      return {
        ok: false,
        error:
          "No platform biometric authenticator is available on this device.",
      };
    }

    return {
      ok: false,
      error:
        "A real WebAuthn challenge must be issued by the NOVA backend before biometric authentication can be completed.",
    };
  } catch {
    return {
      ok: false,
      error: "Biometric authentication could not be started.",
    };
  }
}

export async function signInWithGoogle(
  _remember: boolean,
): Promise<AuthResult> {
  const configured = Boolean(
    import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined,
  );

  if (!configured) {
    return {
      ok: false,
      error:
        "Google SSO is not configured yet. Add VITE_GOOGLE_CLIENT_ID and connect the OAuth callback in the NOVA backend.",
    };
  }

  return {
    ok: false,
    error:
      "Google SSO configuration was detected, but the OAuth callback must be connected to the NOVA backend before authentication can be completed.",
  };
}

export const passwordRules = [
  {
    label: "5+ characters",
    test: (p: string) => p.length >= 5,
  },
  {
    label: "Uppercase letter",
    test: (p: string) => /[A-Z]/.test(p),
  },
  {
    label: "Lowercase letter",
    test: (p: string) => /[a-z]/.test(p),
  },
  {
    label: "Number",
    test: (p: string) => /\d/.test(p),
  },
  {
    label: "Special character",
    test: (p: string) => /[^A-Za-z0-9]/.test(p),
  },
];