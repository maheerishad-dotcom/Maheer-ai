import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode, VoiceName } from '../types';
import { requestTtsAudio, transcribeAudioClip } from '../utils/api';
import { stripMarkdownForSpeech } from '../utils/formatting';
import { getLanguageMeta } from '../utils/i18n';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

interface SpeechRecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface StartListeningOptions {
  autoStopOnSilence?: boolean;
  silenceMs?: number;
  continuous?: boolean;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function useTextToSpeech(defaultVoice: VoiceName) {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionTokenRef = useRef(0);

  const stop = useCallback(() => {
    sessionTokenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setLoadingId(null);
  }, []);

  useEffect(() => stop, [stop]);

  const speak = useCallback(
    async (
      id: string,
      rawText: string,
      language: LanguageCode,
      voiceOverride?: VoiceName,
      options?: { fastFallback?: boolean }
    ) => {
      if (speakingId === id || loadingId === id) {
        stop();
        return;
      }
      stop();

      const token = sessionTokenRef.current;
      const text = stripMarkdownForSpeech(rawText);
      if (!text) return;

      setLoadingId(id);

      try {
        const { audioBase64, mimeType } = await requestTtsAudio({
          text,
          language,
          voice: voiceOverride ?? defaultVoice,
          timeoutMs: options?.fastFallback ? 3800 : 5000,
        });
        if (sessionTokenRef.current !== token) return;

        const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
        audioRef.current = audio;
        setLoadingId(null);
        setSpeakingId(id);

        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });

        if (audioRef.current === audio && sessionTokenRef.current === token) {
          audioRef.current = null;
          setSpeakingId(null);
        }
      } catch {
        if (sessionTokenRef.current !== token) return;
        // Fallback rapidly to browser SpeechSynthesis so voice replies never stall
        setLoadingId(null);
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = getLanguageMeta(language).speechLang;
          utterance.rate = 1.04;
          setSpeakingId(id);
          await new Promise<void>((resolve) => {
            utterance.onend = () => resolve();
            utterance.onerror = () => resolve();
            window.speechSynthesis.speak(utterance);
          });
          if (sessionTokenRef.current === token) {
            setSpeakingId(null);
          }
        } else {
          setSpeakingId(null);
        }
      }
    },
    [defaultVoice, loadingId, speakingId, stop]
  );

  return { speakingId, loadingId, speak, stop };
}

export function useSpeechInput() {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const heardSpeechRef = useRef(false);
  const latestTranscriptRef = useRef('');
  const onTranscriptRef = useRef<((text: string, isFinal: boolean) => void) | null>(null);

  const cleanupTimersAndMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }
    setElapsedSeconds(0);
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
  }, []);

  const startVolumeMeter = useCallback(
    (stream: MediaStream, onSilence?: () => void, silenceMs = 1150) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastSpeechAt = Date.now();

        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            sum += data[i];
          }
          const avg = sum / data.length;
          const normalized = Math.min(1, Math.max(0, (avg - 8) / 72));
          setAudioLevel(normalized);

          if (onSilence) {
            if (normalized > 0.14) {
              heardSpeechRef.current = true;
              lastSpeechAt = Date.now();
            } else if (heardSpeechRef.current && Date.now() - lastSpeechAt >= silenceMs) {
              onSilence();
              return;
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Leave audioLevel at 0; CSS fallback wave animates smoothly
      }
    },
    []
  );

  const stopListening = useCallback(() => {
    cancelledRef.current = false;
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    } else {
      cleanupTimersAndMeter();
    }
    setIsListening(false);
  }, [cleanupTimersAndMeter]);

  const cancelListening = useCallback(() => {
    cancelledRef.current = true;
    latestTranscriptRef.current = '';
    heardSpeechRef.current = false;
    onTranscriptRef.current = null;

    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        if (rec.abort) rec.abort();
        else rec.stop();
      } catch {
        // Ignore abort errors
      }
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    cleanupTimersAndMeter();
    setIsListening(false);
    setIsTranscribing(false);
    setElapsedSeconds(0);
    setError(null);
  }, [cleanupTimersAndMeter]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort?.();
        } catch {
          // Ignore unmount cleanup errors
        }
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore unmount cleanup errors
        }
      }
      cleanupTimersAndMeter();
    };
  }, [cleanupTimersAndMeter]);

  const startListening = useCallback(
    async (
      language: LanguageCode,
      onTranscript: (text: string, isFinal: boolean) => void,
      options?: StartListeningOptions
    ) => {
      setError(null);
      cancelledRef.current = false;
      heardSpeechRef.current = false;
      latestTranscriptRef.current = '';
      onTranscriptRef.current = onTranscript;

      const autoStop = Boolean(options?.autoStopOnSilence);
      const silenceMs = options?.silenceMs ?? 1150;
      const continuous = options?.continuous ?? !autoStop;

      const Ctor = getSpeechRecognitionCtor();

      if (Ctor) {
        try {
          const recognition = new Ctor();
          recognition.lang = getLanguageMeta(language).speechLang;
          recognition.interimResults = true;
          recognition.continuous = continuous;

          // Best-effort live volume meter alongside Web Speech API
          if (navigator.mediaDevices?.getUserMedia) {
            navigator.mediaDevices
              .getUserMedia({ audio: true })
              .then((meterStream) => {
                if (cancelledRef.current || !recognitionRef.current) {
                  meterStream.getTracks().forEach((t) => t.stop());
                  return;
                }
                streamRef.current = meterStream;
                startVolumeMeter(meterStream);
              })
              .catch(() => {
                // SpeechRecognition may still function without AnalyserNode access
              });
          }

          recognition.onresult = (event) => {
            if (cancelledRef.current) return;
            let text = '';
            for (let i = 0; i < event.results.length; i++) {
              text += event.results[i][0]?.transcript || '';
            }
            const clean = text.trim();
            if (!clean) return;

            heardSpeechRef.current = true;
            latestTranscriptRef.current = clean;
            onTranscriptRef.current?.(clean, false);

            if (autoStop) {
              if (silenceTimerRef.current !== null) {
                window.clearTimeout(silenceTimerRef.current);
              }
              silenceTimerRef.current = window.setTimeout(() => {
                const finalVal = latestTranscriptRef.current;
                recognitionRef.current = null;
                try {
                  recognition.stop();
                } catch {
                  // Ignore stop error
                }
                cleanupTimersAndMeter();
                setIsListening(false);
                if (!cancelledRef.current && finalVal) {
                  onTranscriptRef.current?.(finalVal, true);
                }
              }, silenceMs);
            }
          };

          recognition.onerror = (evt) => {
            if (evt.error !== 'no-speech' && evt.error !== 'aborted') {
              setError('Microphone permission is required for voice input.');
            }
            cleanupTimersAndMeter();
            setIsListening(false);
            recognitionRef.current = null;
          };

          recognition.onend = () => {
            const finalVal = latestTranscriptRef.current;
            const shouldEmitFinal = !cancelledRef.current && autoStop && finalVal.length > 0 && silenceTimerRef.current !== null;
            recognitionRef.current = null;
            cleanupTimersAndMeter();
            setIsListening(false);
            if (shouldEmitFinal) {
              onTranscriptRef.current?.(finalVal, true);
            }
          };

          recognitionRef.current = recognition;
          setIsListening(true);
          startTimer();
          recognition.start();
          return;
        } catch {
          cleanupTimersAndMeter();
          // Fall through to MediaRecorder + server Gemini transcription
        }
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Voice input is not supported in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelledRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, { mimeType });
        chunksRef.current = [];
        recorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };

        recorder.onstop = async () => {
          const wasCancelled = cancelledRef.current;
          const callback = onTranscriptRef.current;
          recorderRef.current = null;
          cleanupTimersAndMeter();
          setIsListening(false);

          if (wasCancelled) {
            chunksRef.current = [];
            return;
          }

          const blob = new Blob(chunksRef.current, { type: mimeType });
          chunksRef.current = [];
          if (blob.size < 200) return;

          setIsTranscribing(true);
          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const res = String(reader.result || '');
                resolve(res.split(',')[1] || '');
              };
              reader.onerror = () => reject(new Error('Could not read audio clip.'));
              reader.readAsDataURL(blob);
            });
            const text = await transcribeAudioClip({ audioBase64: base64, mimeType, language });
            if (text && !cancelledRef.current) callback?.(text, true);
          } catch (err) {
            if (!cancelledRef.current) {
              setError(err instanceof Error ? err.message : 'Transcription failed.');
            }
          } finally {
            setIsTranscribing(false);
          }
        };

        setIsListening(true);
        startTimer();
        startVolumeMeter(
          stream,
          autoStop
            ? () => {
                if (recorder.state !== 'inactive') recorder.stop();
              }
            : undefined,
          silenceMs
        );
        recorder.start();
      } catch {
        cleanupTimersAndMeter();
        setError('Microphone access was denied. Enable mic permission to use voice chat.');
        setIsListening(false);
      }
    },
    [cleanupTimersAndMeter, startTimer, startVolumeMeter]
  );

  return {
    isListening,
    isTranscribing,
    audioLevel,
    elapsedSeconds,
    error,
    setError,
    startListening,
    stopListening,
    cancelListening,
  };
}
