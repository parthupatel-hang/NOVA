import { refreshAuthentication } from "@/lib/nova-auth";

const API_BASE =
  (import.meta.env["VITE_NOVA_API_URL"] as string | undefined)?.replace(/\/$/, "") ||
  "http://127.0.0.1:8000";
const API_PREFIX = "/api/v1";
const ACCESS_TOKEN_KEY = "nova.accessToken";

export type NovaConversation = { id: string; title: string; created_at: string; updated_at: string };

export type NovaChatItem = {
  id: string;
  role: "user" | "model";
  content: string;
  created_at: string;
};

export type NovaMemory = {
  id: string;
  content: string;
  category: string;
  source: string;
  created_at: string;
};

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${API_PREFIX}${path}`, { ...options, headers });
  if (response.status === 401 && retry && localStorage.getItem("nova.refreshToken")) {
    const refreshed = await refreshAuthentication();
    if (refreshed.ok) return request<T>(path, options, false);
  }

  if (!response.ok) {
    let message = `NOVA request failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (typeof payload?.detail === "string") message = payload.detail;
    } catch {
      // Keep the HTTP status message.
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function transcribeNovaAudio(audio: Blob): Promise<string> {
  const send = async () => {
    const headers = new Headers();
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const form = new FormData();
    form.append("audio", audio, "nova-voice.wav");
    return fetch(`${API_BASE}${API_PREFIX}/nova/voice/transcribe`, { method: "POST", headers, body: form });
  };
  let response = await send();
  if (response.status === 401 && localStorage.getItem("nova.refreshToken")) {
    const refreshed = await refreshAuthentication();
    if (refreshed.ok) response = await send();
  }
  if (!response.ok) {
    let message = `NOVA voice recognition failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (typeof payload?.detail === "string") message = payload.detail;
    } catch { /* Keep the HTTP status message. */ }
    throw new Error(message);
  }
  const payload = await response.json() as { transcript?: string };
  return (payload.transcript || "").trim();
}

export async function speakNovaText(text: string): Promise<Blob> {
  const body = JSON.stringify({ text });
  const send = async () => {
    const headers = new Headers({ "Content-Type": "application/json" });
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(`${API_BASE}${API_PREFIX}/nova/voice/speak`, { method: "POST", headers, body });
  };
  let response = await send();
  if (response.status === 401 && localStorage.getItem("nova.refreshToken")) {
    const refreshed = await refreshAuthentication();
    if (refreshed.ok) response = await send();
  }
  if (!response.ok) {
    let message = `NOVA voice request failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (typeof payload?.detail === "string") message = payload.detail;
    } catch { /* Keep the HTTP status message. */ }
    throw new Error(message);
  }
  return response.blob();
}

export function listNovaConversations() {
  return request<NovaConversation[]>("/nova/conversations");
}

export function createNovaConversation(title = "New chat", includeWelcome = false) {
  const welcomeQuery = includeWelcome ? "?welcome=true" : "";
  return request<NovaConversation>(`/nova/conversations${welcomeQuery}`, { method: "POST", body: JSON.stringify({ title }) });
}

export function renameNovaConversation(id: string, title: string) {
  return request<NovaConversation>(`/nova/conversations/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ title }) });
}

export function deleteNovaConversation(id: string) {
  return request<void>(`/nova/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function sendNovaMessage(message: string, conversationId?: string | null) {
  return request<{ conversation_id: string; reply: string; model: string; created_at: string }>("/nova/chat", {
    method: "POST",
    body: JSON.stringify({ message, conversation_id: conversationId || null }),
  });
}

export function getNovaChatHistory(conversationId?: string | null) {
  const query = conversationId ? `?conversation_id=${encodeURIComponent(conversationId)}&limit=100` : "?limit=100";
  return request<NovaChatItem[]>(`/nova/chat/history${query}`);
}

export function clearNovaChatHistory() {
  return request<void>("/nova/chat/history", { method: "DELETE" });
}

export function getNovaMemories() {
  return request<NovaMemory[]>("/nova/memories");
}

export function saveNovaMemory(content: string, category = "general") {
  return request<NovaMemory>("/nova/memories", {
    method: "POST",
    body: JSON.stringify({ content, category }),
  });
}

export function deleteNovaMemory(id: string) {
  return request<void>(`/nova/memories/${encodeURIComponent(id)}`, { method: "DELETE" });
}


export type NovaPersonality = {
  style: "balanced" | "friendly" | "professional" | "companion";
  warmth: number;
  humor: number;
  response_detail: "adaptive" | "concise" | "detailed";
  proactivity: "low" | "balanced" | "high";
  address_label: string;
  updated_at: string;
};

export type NovaPersonalityUpdate = Omit<NovaPersonality, "updated_at">;

export function getNovaPersonality() {
  return request<NovaPersonality>("/nova/personality");
}

export function updateNovaPersonality(settings: Partial<NovaPersonalityUpdate>) {
  return request<NovaPersonality>("/nova/personality", {
    method: "PATCH",
    body: JSON.stringify(settings),
  });
}


export async function createNovaLiveVoiceTicket(conversationId: string) {
  return request<{ ticket: string; expires_in: number; model: string; voice: string }>(
    `/nova/voice/live-ticket?conversation_id=${encodeURIComponent(conversationId)}`,
    { method: "POST" },
  );
}

export function getNovaLiveVoiceWebSocketUrl() {
  const base = API_BASE.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
  return `${base}${API_PREFIX}/nova/voice/live`;
}
