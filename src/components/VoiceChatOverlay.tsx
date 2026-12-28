import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, X } from 'lucide-react';
import type { LanguageCode, VoiceName } from '../types';
import { streamChatReply } from '../utils/api';
import { useSpeechInput, useTextToSpeech } from '../hooks/useSpeech';
import { LANGUAGES } from '../utils/i18n';
import { AMBIENT_ORB_SRC } from './MaheerLogo';

interface VoiceChatOverlayProps {
  open: boolean;
  language: LanguageCode;
  voice: VoiceName;
  autoSpeak: boolean;
  onChangeLanguage: (lang: LanguageCode) => void;
  onClose: () => void;
  onExchangeComplete: (userText: string, assistantText: string, language: LanguageCode) => void;
}

const ORB_BAR_MULTIPLIERS = [0.42, 0.72, 1.0, 0.64, 0.9, 0.56, 0.38];

export const VoiceChatOverlay: React.FC<VoiceChatOverlayProps> = ({
  open,
  language,
  voice,
  autoSpeak,
  onChangeLanguage,
  onClose,
  onExchangeComplete,
}) => {
  const [phase, setPhase] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  const transcriptRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const openRef = useRef(open);
  const mutedRef = useRef(muted);
  const languageRef = useRef(language);

  const tts = useTextToSpeech(voice);
  const stt = useSpeechInput();

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const startHandsFreeListening = useCallback(async () => {
    if (!openRef.current || mutedRef.current) {
      setPhase('idle');
      return;
    }
    transcriptRef.current = '';
    setTranscript('');
    setStatusError(null);
    setPhase('listening');

    await stt.startListening(
      languageRef.current,
      (text, isFinal) => {
        transcriptRef.current = text;
        setTranscript(text);
        if (isFinal && openRef.current) {
          void submitSpokenQueryRef.current(text);
        }
      },
      { autoStopOnSilence: true, silenceMs: 1100 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stt.startListening]);

  const submitSpokenQuery = useCallback(
    async (queryText: string) => {
      const clean = queryText.trim();
      if (!clean || !openRef.current) {
        setPhase('idle');
        return;
      }

      setPhase('thinking');
      setReply('');
      setStatusError(null);
      abortRef.current?.abort();
      abortRef.current = new AbortController();

      try {
        const fullReply = await streamChatReply({
          messages: [{ role: 'user', content: clean }],
          language: languageRef.current,
          mode: 'chat',
          fastVoice: true,
          signal: abortRef.current.signal,
          onDelta: (chunk) => setReply((prev) => prev + chunk),
        });

        onExchangeComplete(clean, fullReply, languageRef.current);

        if (!openRef.current) return;

        if (autoSpeak && fullReply.trim()) {
          setPhase('speaking');
          await tts.speak('voice-overlay', fullReply, languageRef.current, voice, {
            fastFallback: true,
          });
        }

        if (openRef.current && !mutedRef.current) {
          await startHandsFreeListening();
        } else {
          setPhase('idle');
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError' && openRef.current) {
          setStatusError(err instanceof Error ? err.message : 'Voice reply failed.');
        }
        setPhase('idle');
      }
    },
    [autoSpeak, onExchangeComplete, startHandsFreeListening, tts, voice]
  );

  const submitSpokenQueryRef = useRef(submitSpokenQuery);
  useEffect(() => {
    submitSpokenQueryRef.current = submitSpokenQuery;
  }, [submitSpokenQuery]);

  // Auto-start hands-free listening when Voice Mode opens
  useEffect(() => {
    if (!open) {
      stt.cancelListening();
      tts.stop();
      abortRef.current?.abort();
      setPhase('idle');
      setMuted(false);
      setTranscript('');
      setReply('');
      setStatusError(null);
      return;
    }

    const timer = window.setTimeout(() => {
      if (openRef.current) {
        void startHandsFreeListening();
      }
    }, 180);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleInterruptOrResume = async () => {
    setStatusError(null);
    if (phase === 'speaking') {
      tts.stop();
      setMuted(false);
      await startHandsFreeListening();
      return;
    }
    if (phase === 'thinking') {
      abortRef.current?.abort();
      setMuted(false);
      await startHandsFreeListening();
      return;
    }
    if (phase === 'listening' && transcriptRef.current.trim()) {
      stt.stopListening();
      await submitSpokenQuery(transcriptRef.current);
      return;
    }
    if (!stt.isListening) {
      setMuted(false);
      await startHandsFreeListening();
    }
  };

  const handleToggleMute = async () => {
    setStatusError(null);
    if (phase === 'speaking' || phase === 'thinking') {
      tts.stop();
      abortRef.current?.abort();
    }

    if (muted || (!stt.isListening && phase === 'idle')) {
      setMuted(false);
      mutedRef.current = false;
      await startHandsFreeListening();
    } else {
      setMuted(true);
      mutedRef.current = true;
      stt.cancelListening();
      setPhase('idle');
    }
  };

  const handleClose = () => {
    stt.cancelListening();
    tts.stop();
    abortRef.current?.abort();
    onClose();
  };

  const orbScale =
    phase === 'listening'
      ? 1 + stt.audioLevel * 0.22
      : phase === 'speaking'
        ? 1.08
        : phase === 'thinking'
          ? 0.96
          : 1;

  const statusText = stt.isTranscribing
    ? 'Transcribing…'
    : phase === 'listening'
      ? 'Listening…'
      : phase === 'thinking'
        ? 'Thinking…'
        : phase === 'speaking'
          ? 'Tap to interrupt'
          : muted
            ? 'Microphone muted'
            : 'Tap mic to speak';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Chat"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#07050c]/98 px-6 py-6 backdrop-blur-xl"
    >
      {/* Top language selector */}
      <div className="flex items-center justify-center">
        <div
          role="group"
          aria-label="Voice chat language"
          className="flex items-center gap-1 rounded-full border border-[#251e3c] bg-[#100d1b] p-1"
        >
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => onChangeLanguage(lang.code)}
              className={`min-h-[34px] whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition ${
                language === lang.code ? 'bg-violet-600 text-white' : 'text-[#9d93b8] hover:text-white'
              }`}
            >
              {lang.nativeLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Center volume-reactive orb + ChatGPT-style bars */}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
        <button
          type="button"
          onClick={handleInterruptOrResume}
          aria-label={
            phase === 'speaking'
              ? 'Interrupt and speak'
              : phase === 'listening'
                ? 'Send spoken message'
                : 'Start listening'
          }
          className="relative flex h-56 w-56 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:h-64 sm:w-64"
        >
          {(phase === 'listening' || phase === 'speaking') && (
            <>
              <span
                aria-hidden="true"
                className="animate-maheer-voice-ring absolute inset-0 rounded-full border border-violet-400/45"
              />
              <span
                aria-hidden="true"
                className="animate-maheer-voice-ring absolute inset-4 rounded-full border border-purple-400/35"
                style={{ animationDelay: '0.6s' }}
              />
            </>
          )}
          <div
            className="maheer-orb-glow relative h-44 w-44 overflow-hidden rounded-full border border-violet-400/35 bg-[#090710] transition-transform duration-150 sm:h-52 sm:w-52"
            style={{ transform: `scale(${orbScale.toFixed(3)})` }}
          >
            <img
              src={AMBIENT_ORB_SRC}
              alt="MAHEER AI voice orb"
              referrerPolicy="no-referrer"
              className="h-full w-full scale-110 object-cover"
            />
          </div>
        </button>

        {/* Live waveform bars */}
        <div aria-hidden="true" className="flex h-8 items-center justify-center gap-1.5">
          {phase === 'thinking' || stt.isTranscribing ? (
            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          ) : (
            ORB_BAR_MULTIPLIERS.map((mult, idx) => {
              const liveHeight =
                phase === 'listening' && stt.audioLevel > 0.04
                  ? Math.min(1, 0.28 + stt.audioLevel * mult * 1.15)
                  : undefined;
              const active = phase === 'listening' || phase === 'speaking';
              return (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full bg-gradient-to-t from-violet-500 to-fuchsia-200 transition-transform duration-100 ${
                    active && liveHeight === undefined ? 'animate-maheer-wave' : ''
                  }`}
                  style={{
                    height: '28px',
                    opacity: active ? 0.95 : 0.3,
                    transform:
                      liveHeight !== undefined
                        ? `scaleY(${liveHeight.toFixed(2)})`
                        : active
                          ? undefined
                          : 'scaleY(0.26)',
                    animationDelay: `${idx * 0.08}s`,
                  }}
                />
              );
            })
          )}
        </div>

        <div className="max-w-lg space-y-2.5">
          <p className="font-display text-lg font-medium text-white">{statusText}</p>
          {transcript && (
            <p
              dir={language === 'ur' ? 'rtl' : 'ltr'}
              className={`text-sm text-violet-200 ${language === 'ur' ? 'font-urdu leading-loose' : ''}`}
            >
              “{transcript}”
            </p>
          )}
          {reply && (
            <p
              dir={language === 'ur' ? 'rtl' : 'ltr'}
              className={`max-h-32 overflow-y-auto text-sm leading-relaxed text-[#c6bcdf] ${
                language === 'ur' ? 'font-urdu leading-loose' : ''
              }`}
            >
              {reply}
            </p>
          )}
          {(statusError || stt.error) && (
            <p
              role="alert"
              className="rounded-2xl border border-rose-500/35 bg-rose-950/35 px-4 py-2 text-xs text-rose-200"
            >
              {statusError || stt.error}
            </p>
          )}
        </div>
      </div>

      {/* ChatGPT-style bottom bar: circular Mute/Mic (left), label (center), circular End X (right) */}
      <div className="mx-auto flex w-full max-w-sm items-center justify-between pb-3">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
            muted
              ? 'bg-rose-600/25 text-rose-300 ring-1 ring-rose-500/50'
              : 'bg-[#1a142d] text-white hover:bg-[#261d40]'
          }`}
        >
          {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </button>

        <span className="text-xs font-medium tracking-wide text-[#9a8fbb]">MAHEER Voice</span>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close voice chat"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-[0_0_24px_rgba(225,29,72,0.4)] transition hover:bg-rose-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
        >
          <X className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
};
