import { useEffect, useState } from "react";
import { Brain, Save, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getNovaPersonality,
  updateNovaPersonality,
  type NovaPersonality,
} from "@/lib/nova-ai";

const defaults: NovaPersonality = {
  style: "balanced",
  warmth: 70,
  humor: 35,
  response_detail: "adaptive",
  proactivity: "balanced",
  address_label: "",
  updated_at: new Date(0).toISOString(),
};

export function HumanInteractionPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const [settings, setSettings] = useState<NovaPersonality>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    getNovaPersonality()
      .then((data) => { if (mounted) setSettings(data); })
      .catch((err: unknown) => {
        if (mounted) setError(err instanceof Error ? err.message : "Could not load personality settings.");
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const update = <K extends keyof NovaPersonality>(key: K, value: NovaPersonality[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await updateNovaPersonality({
        style: settings.style,
        warmth: settings.warmth,
        humor: settings.humor,
        response_detail: settings.response_detail,
        proactivity: settings.proactivity,
        address_label: settings.address_label,
      });
      setSettings(saved);
      onNotice("NOVA interaction preferences saved to your account.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save personality settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="settings-group"><p className="text-sm text-muted-foreground">Loading your personal interaction profile...</p></div>;

  return (
    <div className="space-y-5">
      <div className="settings-group">
        <div className="flex items-center gap-3">
          <div className="flow-icon"><Brain /></div>
          <div>
            <p className="hud-label">HUMAN-LIKE INTERACTION CORE</p>
            <h2 className="mt-1 text-lg font-semibold">Conversation personality</h2>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          Shape how NOVA communicates with this account. These preferences affect tone and response style; they never grant permission to access files, devices, or perform actions.
        </p>
      </div>

      <div className="settings-group space-y-4">
        <label className="setting-row">
          <span><b>Conversation style</b><p>Choose NOVA's default interaction character.</p></span>
          <select value={settings.style} onChange={(e) => update("style", e.target.value as NovaPersonality["style"])}>
            <option value="balanced">Balanced</option>
            <option value="friendly">Friendly</option>
            <option value="professional">Professional</option>
            <option value="companion">Companion-like</option>
          </select>
        </label>
        <label className="setting-row">
          <span><b>Answer length</b><p>How much detail NOVA should normally provide.</p></span>
          <select value={settings.response_detail} onChange={(e) => update("response_detail", e.target.value as NovaPersonality["response_detail"])}>
            <option value="adaptive">Adaptive</option>
            <option value="concise">Concise</option>
            <option value="detailed">Detailed</option>
          </select>
        </label>
        <label className="setting-row">
          <span><b>Proactivity</b><p>How readily NOVA suggests useful next steps.</p></span>
          <select value={settings.proactivity} onChange={(e) => update("proactivity", e.target.value as NovaPersonality["proactivity"])}>
            <option value="low">Low</option>
            <option value="balanced">Balanced</option>
            <option value="high">High</option>
          </select>
        </label>
        <label className="setting-row">
          <span><b>Preferred form of address</b><p>Optional title, used naturally and not in every reply.</p></span>
          <input className="max-w-40 rounded-md border border-border bg-background px-3 py-2 text-sm" maxLength={40} value={settings.address_label} onChange={(e) => update("address_label", e.target.value)} placeholder="e.g. Sir" />
        </label>
      </div>

      <div className="settings-group space-y-5">
        <div>
          <div className="mb-2 flex justify-between text-sm"><b>Warmth</b><span>{settings.warmth}%</span></div>
          <input className="w-full accent-primary" type="range" min="0" max="100" value={settings.warmth} onChange={(e) => update("warmth", Number(e.target.value))} />
          <p className="mt-1 text-xs text-muted-foreground">Controls how warm and encouraging NOVA's wording is.</p>
        </div>
        <div>
          <div className="mb-2 flex justify-between text-sm"><b>Humor</b><span>{settings.humor}%</span></div>
          <input className="w-full accent-primary" type="range" min="0" max="100" value={settings.humor} onChange={(e) => update("humor", Number(e.target.value))} />
          <p className="mt-1 text-xs text-muted-foreground">Humor is suppressed in serious, sensitive, or distressing situations.</p>
        </div>
      </div>

      {error && <p className="warning-text" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={saving}><Save />{saving ? "Saving..." : "Save interaction profile"}</Button>
        <span className="text-xs text-muted-foreground"><Sparkles className="mr-1 inline" size={13} />Applied to future NOVA conversations for this account.</span>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">NOVA can adapt its communication and respond supportively, but it does not experience human emotions or consciousness. Detected tone is only an uncertain language cue, not a diagnosis.</p>
    </div>
  );
}
