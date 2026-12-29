import { useEffect, useState } from "react";
import { getLocalUser } from "@/lib/nova-auth";

export type NovaProfile = { id: string; email: string; fullName: string; username: string | null; avatarUrl: string | null };
const avatarKey = () => `nova.account.${getLocalUser()?.id || "guest"}.avatar`;

export async function loadProfile(): Promise<NovaProfile | null> {
  const user = getLocalUser();
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName || user.email.split("@")[0] || "",
    username: user.username || null,
    avatarUrl: localStorage.getItem(avatarKey()),
  };
}

export async function uploadAvatar(file: File): Promise<{ ok: boolean; error?: string }> {
  if (!file.type.startsWith("image/")) return { ok: false, error: "Please choose an image file." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "Image must be under 5 MB." };
  const reader = new FileReader();
  return new Promise((resolve) => {
    reader.onload = () => {
      localStorage.setItem(avatarKey(), String(reader.result));
      resolve({ ok: true });
    };
    reader.onerror = () => resolve({ ok: false, error: "Unable to read the image." });
    reader.readAsDataURL(file);
  });
}

export function useProfile() {
  const [profile, setProfile] = useState<NovaProfile | null>(null);
  const refresh = () => loadProfile().then(setProfile);
  useEffect(() => { void refresh(); }, []);
  return { profile, refresh };
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "N";
}
