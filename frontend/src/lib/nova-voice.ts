import { useCallback, useEffect, useRef, useState } from "react";
import { speakNovaText, transcribeNovaAudio } from "@/lib/nova-ai";

export type NovaVoiceStatus = "idle" | "listening" | "thinking" | "speaking" | "error";
type VoiceCallbacks = {
  onTranscript: (text: string) => Promise<string | void>;
  onStatus: (status: NovaVoiceStatus) => void;
  onError: (message: string) => void;
};
type Locale = "en-IN" | "hi-IN" | "gu-IN";

function detectLocale(text: string): Locale {
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu-IN";
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  const gujarati = new Set(["kem", "chhe", "che", "shu", "su", "mare", "tane", "mane", "aapde", "have", "nathi", "thay", "thai", "joi", "aapo", "karo", "karvu", "krvu", "pela", "pachi", "sathe", "jode", "eni", "ene", "aavu", "samjavo", "barabar", "gujarati", "guj"]);
  const hindi = new Set(["kya", "hai", "hain", "mujhe", "tum", "aap", "kaise", "karna", "chahiye", "mera", "meri", "kyun", "nahi", "abhi", "batao", "theek", "accha", "hindi"]);
  const guCount = words.filter((word) => gujarati.has(word)).length;
  const hiCount = words.filter((word) => hindi.has(word)).length;
  if (guCount >= 1 && guCount > hiCount) return "gu-IN";
  if (hiCount >= 1 && hiCount > guCount) return "hi-IN";
  const browserLocale = (navigator.language || "en-IN").toLowerCase();
  if (browserLocale.startsWith("gu")) return "gu-IN";
  if (browserLocale.startsWith("hi")) return "hi-IN";
  return "en-IN";
}

function encodePcmWav(chunks: Float32Array[], sampleRate: number): Blob {
  const totalSamples = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const source = new Float32Array(totalSamples);
  let offset = 0;
  for (const chunk of chunks) { source.set(chunk, offset); offset += chunk.length; }
  const targetRate = 16000;
  const ratio = sampleRate / targetRate;
  const targetLength = Math.max(1, Math.floor(source.length / ratio));
  const buffer = new ArrayBuffer(44 + targetLength * 2);
  const view = new DataView(buffer);
  const write = (position: number, value: string) => { for (let i = 0; i < value.length; i += 1) view.setUint8(position + i, value.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + targetLength * 2, true); write(8, "WAVE");
  write(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, targetRate, true); view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, targetLength * 2, true);
  for (let i = 0; i < targetLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(source.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < Math.max(start + 1, end); j += 1) sum += source[Math.min(j, source.length - 1)] || 0;
    const sample = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Speak the one-time welcome message when a new browser-tab session starts. */
export function speakNovaGreeting(text: string): void {
  if (!("speechSynthesis" in window) || !text.trim()) return;
  speakWithBrowserFallback(text, detectLocale(text), () => undefined, () => undefined);
}

function speakWithBrowserFallback(text: string, locale: Locale, onStart: () => void, onEnd: () => void) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = locale; utterance.rate = 1; utterance.pitch = 0.92;
  const voices = window.speechSynthesis.getVoices();
  const prefix = locale.slice(0, 2).toLowerCase();
  const maleNames: Record<Locale, string[]> = {
    "en-IN": ["prabhat", "arjun", "david", "guy", "mark", "male"],
    "hi-IN": ["madhur", "arjun", "kunal", "rehaan", "male"],
    "gu-IN": ["niranjan", "male"],
  };
  const localVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith(prefix));
  const maleVoice = localVoices.find((voice) => maleNames[locale].some((name) => voice.name.toLowerCase().includes(name)));
  if (maleVoice) utterance.voice = maleVoice;
  else if (localVoices[0]) utterance.voice = localVoices[0];
  utterance.onstart = onStart; utterance.onend = onEnd; utterance.onerror = onEnd;
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance);
}

/** Multilingual, user-initiated microphone loop. Audio is sent to Gemini only after speech ends. */
export function useNovaVoice({ onTranscript, onStatus, onError }: VoiceCallbacks) {
  const [active, setActive] = useState(false);
  const activeRef = useRef(false);
  const busyRef = useRef(false);
  const captureRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const captureTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onTranscript, onStatus, onError });
  const startListeningRef = useRef<() => void>(() => undefined);

  useEffect(() => { callbacksRef.current = { onTranscript, onStatus, onError }; }, [onTranscript, onStatus, onError]);

  const clearAudio = useCallback(() => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.onended = null; audioRef.current.onerror = null; audioRef.current = null; }
    if (audioUrlRef.current) { URL.revokeObjectURL(audioUrlRef.current); audioUrlRef.current = null; }
  }, []);

  const stopCapture = useCallback(() => {
    captureRef.current = false;
    if (captureTimerRef.current !== null) { window.clearTimeout(captureTimerRef.current); captureTimerRef.current = null; }
    if (processorRef.current) { processorRef.current.onaudioprocess = null; try { processorRef.current.disconnect(); } catch { /* already disconnected */ } processorRef.current = null; }
    try { sourceRef.current?.disconnect(); } catch { /* already disconnected */ }
    sourceRef.current = null;
    try { silentGainRef.current?.disconnect(); } catch { /* already disconnected */ }
    silentGainRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    const context = contextRef.current; contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false; busyRef.current = false; setActive(false);
    if (restartTimerRef.current !== null) { window.clearTimeout(restartTimerRef.current); restartTimerRef.current = null; }
    stopCapture(); clearAudio();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    callbacksRef.current.onStatus("idle");
  }, [clearAudio, stopCapture]);

  const startListening = useCallback(() => {
    if (!activeRef.current || busyRef.current || captureRef.current) return;
    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (!activeRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
        const context = new AudioContext();
        const source = context.createMediaStreamSource(stream);
        const processor = context.createScriptProcessor(4096, 1, 1);
        const silentGain = context.createGain(); silentGain.gain.value = 0;
        streamRef.current = stream; contextRef.current = context; sourceRef.current = source; processorRef.current = processor; silentGainRef.current = silentGain;
        const chunks: Float32Array[] = [];
        let speechStarted = false;
        let silenceMs = 0;
        let totalMs = 0;
        let finished = false;
        captureRef.current = true;
        callbacksRef.current.onStatus("listening");

        const finish = async () => {
          if (finished) return;
          finished = true;
          stopCapture();
          const wav = encodePcmWav(chunks, context.sampleRate);
          if (!speechStarted || wav.size < 1200) {
            if (activeRef.current) restartTimerRef.current = window.setTimeout(() => startListeningRef.current(), 250);
            return;
          }
          busyRef.current = true;
          callbacksRef.current.onStatus("thinking");
          try {
            const transcript = await transcribeNovaAudio(wav);
            if (!transcript || !activeRef.current) { busyRef.current = false; if (activeRef.current) startListeningRef.current(); return; }
            const reply = await callbacksRef.current.onTranscript(transcript);
            if (reply && activeRef.current) {
              const locale = detectLocale(reply);
              try {
                const blob = await speakNovaText(reply);
                if (!activeRef.current) { busyRef.current = false; return; }
                clearAudio();
                const url = URL.createObjectURL(blob); audioUrlRef.current = url;
                const audio = new Audio(url); audioRef.current = audio;
                audio.onplay = () => callbacksRef.current.onStatus("speaking");
                audio.onended = () => { clearAudio(); busyRef.current = false; if (activeRef.current) startListeningRef.current(); };
                audio.onerror = () => { clearAudio(); busyRef.current = false; if (activeRef.current) startListeningRef.current(); };
                await audio.play();
              } catch {
                clearAudio();
                if (!activeRef.current) { busyRef.current = false; return; }
                speakWithBrowserFallback(reply, locale, () => callbacksRef.current.onStatus("speaking"), () => {
                  busyRef.current = false; if (activeRef.current) startListeningRef.current();
                });
              }
            } else { busyRef.current = false; if (activeRef.current) startListeningRef.current(); }
          } catch (error) {
            busyRef.current = false;
            callbacksRef.current.onError(error instanceof Error ? error.message : "NOVA voice conversation failed.");
            if (activeRef.current) startListeningRef.current();
          }
        };

        processor.onaudioprocess = (event) => {
          if (!captureRef.current || finished) return;
          const input = event.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(input));
          let power = 0; for (let i = 0; i < input.length; i += 1) { const sample = input[i] ?? 0; power += sample * sample; }
          const rms = Math.sqrt(power / input.length);
          const duration = (input.length / context.sampleRate) * 1000;
          totalMs += duration;
          if (rms > 0.018) { speechStarted = true; silenceMs = 0; }
          else if (speechStarted) silenceMs += duration;
          if ((speechStarted && silenceMs >= 950) || totalMs >= 14000) void finish();
        };
        source.connect(processor); processor.connect(silentGain); silentGain.connect(context.destination);
        captureTimerRef.current = window.setTimeout(() => {
          if (speechStarted) void finish();
          else void finish();
        }, 16000);
      } catch (error) {
        stopCapture(); activeRef.current = false; setActive(false); busyRef.current = false;
        callbacksRef.current.onStatus("error");
        const message = error instanceof DOMException && error.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow microphone access for NOVA in browser site settings."
          : "NOVA could not access the microphone. Check that a microphone is connected and enabled.";
        callbacksRef.current.onError(message);
      }
    })();
  }, [clearAudio, stopCapture]);

  useEffect(() => { startListeningRef.current = startListening; }, [startListening]);
  const start = useCallback(() => {
    if (!navigator.mediaDevices?.getUserMedia) { callbacksRef.current.onError("Microphone capture is not supported in this browser. Use the latest Chrome or Edge."); return; }
    activeRef.current = true; busyRef.current = false; setActive(true); startListeningRef.current();
  }, []);
  const toggle = useCallback(() => { if (activeRef.current) stop(); else start(); }, [start, stop]);

  useEffect(() => () => {
    activeRef.current = false;
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    stopCapture(); clearAudio();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [clearAudio, stopCapture]);

  return { active, toggle, stop };
}
