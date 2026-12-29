import { Cpu } from "lucide-react";
import { cn } from "@/lib/utils";

export type NovaState = "IDLE" | "LISTENING" | "THINKING" | "PROCESSING" | "SPEAKING" | "EXECUTING" | "WARNING" | "SECURITY LOCKDOWN";

export function NovaCore({ state = "IDLE", size = "lg" }: { state?: NovaState; size?: "sm" | "lg" }) {
  const alert = state === "WARNING" || state === "SECURITY LOCKDOWN";
  const speaking = state === "SPEAKING";
  const listening = state === "LISTENING";
  const thinking = state === "THINKING" || state === "PROCESSING" || state === "EXECUTING";
  return (
    <div className={cn("nova-core", size === "sm" ? "nova-core-sm" : "nova-core-lg", alert && "nova-core-alert", state !== "IDLE" && "nova-core-active", speaking && "nova-core-speaking", listening && "nova-core-listening", thinking && "nova-core-thinking")} aria-label={`NOVA status: ${state}`}>
      <div className="nova-orbit nova-orbit-a" /><div className="nova-orbit nova-orbit-b" /><div className="nova-orbit nova-orbit-c" />
      <div className="nova-audio-rings" aria-hidden="true"><i/><i/><i/><i/><i/></div>
      <div className="nova-core-center"><Cpu aria-hidden="true" /><span>N</span></div>
      <div className="nova-scan" />
      {speaking && <div className="nova-speaking-label" aria-hidden="true">SPEAKING</div>}
    </div>
  );
}
