import { createLogger } from "@/lib/logger";

export type BookcaseSound = "hover" | "pull";

export interface BookcaseSoundPlayer {
  play: (sound: BookcaseSound) => void;
  dispose: () => void;
}

const logger = createLogger("BookcaseSounds", { sendToServer: false });

export function createBookcaseSoundPlayer(): BookcaseSoundPlayer {
  let context: AudioContext | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let disposed = false;
  let lastHoverAt = Number.NEGATIVE_INFINITY;

  function getContext() {
    if (disposed || typeof window === "undefined" || !window.AudioContext) {
      return null;
    }

    context ??= new window.AudioContext();
    if (context.state === "suspended") {
      void context.resume().catch((error: unknown) => {
        logger.warn("Не удалось активировать звук книжного шкафа", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
    return context;
  }

  function getNoiseBuffer(audioContext: AudioContext) {
    if (noiseBuffer?.sampleRate === audioContext.sampleRate) return noiseBuffer;

    const length = Math.ceil(audioContext.sampleRate * 0.2);
    noiseBuffer = audioContext.createBuffer(
      1,
      length,
      audioContext.sampleRate,
    );
    const samples = noiseBuffer.getChannelData(0);
    for (let index = 0; index < length; index++) {
      samples[index] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  function playNoise(
    audioContext: AudioContext,
    at: number,
    duration: number,
    frequency: number,
    level: number,
  ) {
    const source = audioContext.createBufferSource();
    source.buffer = getNoiseBuffer(audioContext);
    const filter = audioContext.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(frequency, at);
    filter.Q.value = 0.8;
    const envelope = audioContext.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.linearRampToValueAtTime(level, at + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter).connect(envelope).connect(audioContext.destination);
    source.start(at);
    source.stop(at + duration + 0.01);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }

  function playBody(
    audioContext: AudioContext,
    at: number,
    duration: number,
    from: number,
    to: number,
    level: number,
  ) {
    const oscillator = audioContext.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + duration);
    const envelope = audioContext.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(level, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(envelope).connect(audioContext.destination);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.01);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  return {
    play(sound) {
      const audioContext = getContext();
      if (!audioContext) return;

      const at = audioContext.currentTime;
      if (sound === "hover") {
        if (at - lastHoverAt < 0.08) return;
        lastHoverAt = at;
        playNoise(audioContext, at, 0.025, 2600, 0.012);
        return;
      }

      playNoise(audioContext, at, 0.11, 1150, 0.035);
      playBody(audioContext, at, 0.1, 175, 118, 0.025);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (context) {
        void context.close().catch((error: unknown) => {
          logger.warn("Не удалось закрыть аудиоконтекст книжного шкафа", {
            error: error instanceof Error ? error.message : String(error),
          });
        });
        context = null;
        noiseBuffer = null;
      }
    },
  };
}
