import { useCallback, useEffect, useRef, useState } from "react";
import { createNovaLiveVoiceTicket, getNovaLiveVoiceWebSocketUrl } from "@/lib/nova-ai";

export type LiveVoiceStatus = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "error";
type Callbacks = {
  onStatus: (status: LiveVoiceStatus) => void;
  onTurnComplete: (userText: string, assistantText: string) => void;
  onError: (message: string) => void;
};

function encodePcm16(input: ArrayLike<number>, inputRate: number, outputRate = 16000): ArrayBuffer {
  const ratio = inputRate / outputRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const buffer = new ArrayBuffer(outputLength * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < outputLength; i += 1) {
    const sourceIndex = i * ratio;
    const left = Math.floor(sourceIndex);
    const right = Math.min(input.length - 1, left + 1);
    const fraction = sourceIndex - left;
    const leftSample = input[left] ?? 0;
    const rightSample = input[right] ?? leftSample;
    const sample = Math.max(-1, Math.min(1, leftSample * (1 - fraction) + rightSample * fraction));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return buffer;
}

function decodePcm16(data: ArrayBuffer): Float32Array {
  const view = new DataView(data);
  const samples = new Float32Array(Math.floor(data.byteLength / 2));
  for (let i = 0; i < samples.length; i += 1) samples[i] = view.getInt16(i * 2, true) / 32768;
  return samples;
}

const AUDIO_WORKLET_SOURCE = `
class NovaPcmCapture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length) this.port.postMessage(channel.slice());
    return true;
  }
}
registerProcessor("nova-pcm-capture", NovaPcmCapture);
`;

/** Gemini Live browser bridge. Audio is streamed only during an explicit user-started session. */
export function useNovaLiveVoice({ conversationId, onStatus, onTurnComplete, onError }: Callbacks & { conversationId: string | null }) {
  const [active, setActive] = useState(false);
  const activeRef = useRef(false);
  const startingRef = useRef(false);
  const socketRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | AudioWorkletNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const workletUrlRef = useRef<string | null>(null);
  const playingRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef(0);
  const callbacksRef = useRef({ onStatus, onTurnComplete, onError });
  const conversationRef = useRef(conversationId);

  useEffect(() => { callbacksRef.current = { onStatus, onTurnComplete, onError }; }, [onStatus, onTurnComplete, onError]);
  useEffect(() => { conversationRef.current = conversationId; }, [conversationId]);

  const status = useCallback((value: LiveVoiceStatus) => callbacksRef.current.onStatus(value), []);

  const clearAudio = useCallback(() => {
    for (const source of playingRef.current) {
      try { source.stop(); } catch { /* already stopped */ }
      try { source.disconnect(); } catch { /* already disconnected */ }
    }
    playingRef.current.clear();
    nextPlayTimeRef.current = 0;
  }, []);

  const cleanup = useCallback((sendStop: boolean) => {
    activeRef.current = false;
    startingRef.current = false;
    setActive(false);
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket) {
      if (sendStop && socket.readyState === WebSocket.OPEN) {
        try { socket.send(JSON.stringify({ type: "stop" })); } catch { /* socket may be closing */ }
      }
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        try { socket.close(1000, "NOVA voice stopped"); } catch { /* already closed */ }
      }
    }
    const processor = processorRef.current;
    processorRef.current = null;
    if (processor) {
      if (processor instanceof ScriptProcessorNode) processor.onaudioprocess = null;
      else processor.port.onmessage = null;
      try { processor.disconnect(); } catch { /* already disconnected */ }
    }
    try { sourceRef.current?.disconnect(); } catch { /* already disconnected */ }
    sourceRef.current = null;
    try { silentGainRef.current?.disconnect(); } catch { /* already disconnected */ }
    silentGainRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    const inputContext = inputContextRef.current;
    inputContextRef.current = null;
    if (inputContext && inputContext.state !== "closed") void inputContext.close().catch(() => undefined);
    clearAudio();
    const outputContext = outputContextRef.current;
    outputContextRef.current = null;
    if (outputContext && outputContext.state !== "closed") void outputContext.close().catch(() => undefined);
    if (workletUrlRef.current) {
      URL.revokeObjectURL(workletUrlRef.current);
      workletUrlRef.current = null;
    }
    status("idle");
  }, [clearAudio, status]);

  const stop = useCallback(() => cleanup(true), [cleanup]);

  const start = useCallback(async (): Promise<boolean> => {
    if (activeRef.current) return true;
    if (startingRef.current) return false;
    startingRef.current = true;
    const currentConversation = conversationRef.current;
    if (!currentConversation) {
      startingRef.current = false;
      callbacksRef.current.onError("Create or select a NOVA chat before starting Live Voice.");
      return false;
    }
    status("connecting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser does not provide microphone access. Open NOVA on localhost or through HTTPS.");
      }
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!startingRef.current) {
        media.getTracks().forEach(track => track.stop());
        return false;
      }
      streamRef.current = media;
      const [ticket] = await Promise.all([createNovaLiveVoiceTicket(currentConversation)]);
      if (!startingRef.current) return false;

      const inputContext = new AudioContext();
      const outputContext = new AudioContext();
      inputContextRef.current = inputContext;
      outputContextRef.current = outputContext;
      await Promise.all([inputContext.resume(), outputContext.resume()]);
      if (!startingRef.current) return false;

      const socket = new WebSocket(`${getNovaLiveVoiceWebSocketUrl()}?ticket=${encodeURIComponent(ticket.ticket)}`);
      socket.binaryType = "arraybuffer";
      socketRef.current = socket;
      const ready = await new Promise<boolean>((resolve, reject) => {
        let settled = false;
        const settle = (callback: () => void) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          callback();
        };
        const timeout = window.setTimeout(() => settle(() => reject(new Error("NOVA Live Voice connection timed out."))), 25000);
        socket.onerror = () => settle(() => reject(new Error("NOVA Live Voice could not connect. Check Gemini Live access and the backend terminal.")));
        socket.onclose = event => {
          if (activeRef.current) {
            callbacksRef.current.onError(`NOVA Live Voice disconnected (${event.code}).`);
            status("error");
            cleanup(false);
          }
          settle(() => resolve(false));
        };
        socket.onmessage = event => {
          if (typeof event.data === "string") {
            let payload: any;
            try { payload = JSON.parse(event.data); } catch { return; }
            if (payload.type === "ready") {
              settle(() => resolve(true));
              activeRef.current = true;
              startingRef.current = false;
              setActive(true);
              status("listening");
            } else if (payload.type === "error") {
              settle(() => reject(new Error(String(payload.message || "NOVA Live Voice failed to start."))));
            } else if (payload.type === "transcript") {
              status(payload.role === "nova" ? "speaking" : "thinking");
            } else if (payload.type === "interrupted") {
              clearAudio();
              status("listening");
            } else if (payload.type === "turn_complete") {
              callbacksRef.current.onTurnComplete(String(payload.user_text || ""), String(payload.assistant_text || ""));
              status("listening");
            }
          } else if (event.data instanceof ArrayBuffer) {
            const outputContextNow = outputContextRef.current;
            if (!outputContextNow || outputContextNow.state === "closed") return;
            const samples = decodePcm16(event.data);
            if (!samples.length) return;
            const audioBuffer = outputContextNow.createBuffer(1, samples.length, 24000);
            audioBuffer.getChannelData(0).set(samples);
            const source = outputContextNow.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(outputContextNow.destination);
            const startAt = Math.max(nextPlayTimeRef.current, outputContextNow.currentTime + 0.025);
            nextPlayTimeRef.current = startAt + audioBuffer.duration;
            playingRef.current.add(source);
            source.onended = () => { playingRef.current.delete(source); try { source.disconnect(); } catch { /* no-op */ } };
            source.start(startAt);
          }
        };
      });
      if (!ready || !activeRef.current) throw new Error("NOVA Live Voice session closed before becoming ready.");

      const source = inputContext.createMediaStreamSource(media);
      const silentGain = inputContext.createGain();
      silentGain.gain.value = 0;
      sourceRef.current = source;
      silentGainRef.current = silentGain;

      const sendAudio = (samples: ArrayLike<number>) => {
        const currentSocket = socketRef.current;
        if (!activeRef.current || !currentSocket || currentSocket.readyState !== WebSocket.OPEN) return;
        // Avoid unbounded buffering if the network or backend temporarily falls behind.
        if (currentSocket.bufferedAmount > 512 * 1024) return;
        const pcm = encodePcm16(samples, inputContext.sampleRate, 16000);
        if (pcm.byteLength) currentSocket.send(pcm);
      };

      if (inputContext.audioWorklet && typeof AudioWorkletNode !== "undefined") {
        const workletBlob = new Blob([AUDIO_WORKLET_SOURCE], { type: "text/javascript" });
        const workletUrl = URL.createObjectURL(workletBlob);
        workletUrlRef.current = workletUrl;
        await inputContext.audioWorklet.addModule(workletUrl);
        if (!activeRef.current) return false;
        const processor = new AudioWorkletNode(inputContext, "nova-pcm-capture", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
        });
        processor.port.onmessage = event => {
          if (event.data instanceof Float32Array) sendAudio(event.data);
        };
        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputContext.destination);
        processorRef.current = processor;
      } else {
        // Compatibility fallback for browsers without AudioWorklet support.
        const processor = inputContext.createScriptProcessor(2048, 1, 1);
        processor.onaudioprocess = event => sendAudio(event.inputBuffer.getChannelData(0));
        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputContext.destination);
        processorRef.current = processor;
      }

      const microphoneTrack = media.getAudioTracks()[0];
      if (microphoneTrack) {
        microphoneTrack.onended = () => {
          if (!activeRef.current) return;
          callbacksRef.current.onError("The microphone disconnected. NOVA stopped the voice session safely.");
          cleanup(false);
        };
      }
      return true;
    } catch (error) {
      cleanup(false);
      const message = error instanceof Error ? error.message : "NOVA Live Voice could not start.";
      callbacksRef.current.onError(message);
      status("error");
      return false;
    } finally {
      startingRef.current = false;
    }
  }, [cleanup, clearAudio, status]);

  useEffect(() => () => cleanup(false), [cleanup]);
  return { active, start, stop };
}
