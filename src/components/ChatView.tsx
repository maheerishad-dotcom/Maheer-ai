import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  Loader2,
  Mic,
  Share2,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { ChatMessage, LanguageCode } from '../types';
import { detectScriptFontClass, detectTextDirection } from '../utils/formatting';
import { LANGUAGES, UI_COPY } from '../utils/i18n';
import { AMBIENT_ORB_SRC, MaheerLogo } from './MaheerLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatViewProps {
  messages: ChatMessage[];
  language: LanguageCode;
  isStreaming: boolean;
  speakingId: string | null;
  ttsLoadingId: string | null;
  isDictating: boolean;
  isTranscribing: boolean;
  audioLevel?: number;
  elapsedSeconds?: number;
  micError: string | null;
  onChangeLanguage: (lang: LanguageCode) => void;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onToggleSpeak: (msg: ChatMessage) => void;
  onStartDictation: (onText: (text: string, isFinal?: boolean) => void) => void;
  onStopDictation: () => void;
  onCancelDictation: () => void;
  onOpenVoiceChat: () => void;
}

const WAVE_BAR_MULTIPLIERS = [
  0.34, 0.56, 0.82, 0.48, 0.94, 0.68, 0.4, 0.86, 1.0, 0.62, 0.78, 0.44, 0.9, 0.58, 0.72, 0.38,
  0.84, 0.52,
];

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  language,
  isStreaming,
  speakingId,
  ttsLoadingId,
  isDictating,
  isTranscribing,
  audioLevel = 0,
  elapsedSeconds = 0,
  micError,
  onChangeLanguage,
  onSendMessage,
  onStopStreaming,
  onToggleSpeak,
  onStartDictation,
  onStopDictation,
  onCancelDictation,
  onOpenVoiceChat,
}) => {
  const [input, setInput] = useState('');
  const [draftBeforeDictation, setDraftBeforeDictation] = useState('');
  const [liveDictationPreview, setLiveDictationPreview] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [orbFailed, setOrbFailed] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingSendAfterTranscribeRef = useRef(false);
  const inputRef = useRef('');

  useEffect(() => {
    inputRef.current = input;
  }, [input]);

  const copy = UI_COPY[language];
  const inputDir = detectTextDirection(input, language);
  const inputScript = detectScriptFontClass(input, language);
  const hasText = input.trim().length > 0;
  const showDictationBar = isDictating || isTranscribing;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth', block: 'end' });
  }, [messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [input, showDictationBar]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    setLiveDictationPreview('');
    onSendMessage(trimmed);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleShare = async (msg: ChatMessage) => {
    const shareText = `${msg.content}\n\n— MAHEER AI`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'MAHEER AI', text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setSharedId(msg.id);
      setTimeout(() => setSharedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // User canceled share sheet
    }
  };

  const handleStartDictation = () => {
    const base = input.trim();
    setDraftBeforeDictation(base);
    setLiveDictationPreview('');
    pendingSendAfterTranscribeRef.current = false;

    onStartDictation((spoken, isFinal) => {
      const combined = base ? `${base} ${spoken}` : spoken;
      setLiveDictationPreview(spoken);
      setInput(combined);

      if (isFinal && pendingSendAfterTranscribeRef.current) {
        pendingSendAfterTranscribeRef.current = false;
        setLiveDictationPreview('');
        setInput('');
        onSendMessage(combined.trim());
      }
    });
  };

  const handleConfirmDictation = () => {
    pendingSendAfterTranscribeRef.current = false;
    setLiveDictationPreview('');
    onStopDictation();
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleCancelDictation = () => {
    pendingSendAfterTranscribeRef.current = false;
    setLiveDictationPreview('');
    setInput(draftBeforeDictation);
    onCancelDictation();
  };

  const handleSendDictation = () => {
    const current = inputRef.current.trim();
    if (current) {
      pendingSendAfterTranscribeRef.current = false;
      onStopDictation();
      setLiveDictationPreview('');
      setInput('');
      onSendMessage(current);
      return;
    }
    // Wait for MediaRecorder transcription fallback to complete, then auto-send
    pendingSendAfterTranscribeRef.current = true;
    onStopDictation();
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#08070d]">
      {/* Scrollable conversation feed */}
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-5 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-3xl">
          {messages.length === 0 ? (
            <div className="flex min-h-[58vh] flex-col items-center justify-center py-8 text-center animate-maheer-rise">
              <div className="relative mb-6">
                {!orbFailed ? (
                  <div className="maheer-orb-glow h-28 w-28 overflow-hidden rounded-full border border-violet-400/25 bg-[#090710] sm:h-32 sm:w-32">
                    <img
                      src={AMBIENT_ORB_SRC}
                      alt="MAHEER AI orb"
                      referrerPolicy="no-referrer"
                      onError={() => setOrbFailed(true)}
                      className="h-full w-full scale-110 object-cover animate-maheer-breathe"
                    />
                  </div>
                ) : (
                  <MaheerLogo size="xl" glow breathe />
                )}
              </div>

              <h1
                dir={language === 'ur' ? 'rtl' : 'ltr'}
                className={`font-display text-2xl font-semibold tracking-tight text-white sm:text-4xl ${
                  language === 'ur' ? 'font-urdu leading-loose' : language === 'hi' ? 'font-hindi' : ''
                }`}
                style={{ textWrap: 'balance' }}
              >
                {copy.greeting}
              </h1>
              <p
                dir={language === 'ur' ? 'rtl' : 'ltr'}
                className={`mt-3 max-w-xl text-sm leading-relaxed text-[#9e94ba] sm:text-[15px] ${
                  language === 'ur' ? 'font-urdu leading-loose' : language === 'hi' ? 'font-hindi' : ''
                }`}
              >
                {copy.subtitle}
              </p>

              {/* Starter prompts */}
              <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {copy.suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    dir={language === 'ur' ? 'rtl' : 'ltr'}
                    onClick={() => onSendMessage(prompt)}
                    className={`group flex min-h-[56px] items-center rounded-2xl border border-[#241d3a] bg-[#0f0c19] px-4 py-3 text-sm text-[#ddd6f3] transition hover:border-violet-500/50 hover:bg-[#161126] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                      language === 'ur' ? 'font-urdu text-right leading-loose' : 'text-left'
                    } ${language === 'hi' ? 'font-hindi' : ''}`}
                  >
                    <span className="line-clamp-2">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const dir = detectTextDirection(msg.content, msg.language);
                const scriptClass = detectScriptFontClass(msg.content, msg.language);
                const isSpeaking = speakingId === msg.id;
                const isLoadingAudio = ttsLoadingId === msg.id;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end animate-maheer-rise">
                      <div
                        dir={dir}
                        className={`max-w-[86%] rounded-3xl rounded-tr-lg bg-gradient-to-br from-[#3b1c78] to-[#261252] px-4 py-3 text-[15px] leading-relaxed text-[#f7f4ff] ring-1 ring-violet-400/20 sm:max-w-[78%] sm:px-5 ${scriptClass}`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3 animate-maheer-rise sm:gap-4">
                    <MaheerLogo size="xs" glow={false} className="mt-1" />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2 text-xs text-[#8f84ac]">
                        <span className="font-medium text-violet-200/90">MAHEER AI</span>
                        {msg.mode !== 'chat' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.mode}</span>
                          </>
                        )}
                      </div>

                      {msg.error ? (
                        <div className="rounded-2xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
                          {msg.content}
                        </div>
                      ) : msg.content ? (
                        <MarkdownRenderer content={msg.content} language={msg.language} />
                      ) : (
                        <div className="flex items-center gap-2 py-2 text-sm text-[#a69cbf]">
                          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                          <span>Thinking…</span>
                        </div>
                      )}

                      {msg.content && !msg.error && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleSpeak(msg)}
                            aria-label={isSpeaking ? 'Stop reading message' : 'Read message aloud'}
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                              isSpeaking
                                ? 'bg-violet-600/25 text-violet-200'
                                : 'text-[#968cb2] hover:bg-[#161126] hover:text-white'
                            }`}
                          >
                            {isLoadingAudio ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isSpeaking ? (
                              <Square className="h-3 w-3 fill-current" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                            <span className="whitespace-nowrap">
                              {isSpeaking ? copy.stop : copy.listen}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(msg)}
                            aria-label="Copy message"
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#968cb2] transition hover:bg-[#161126] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                          >
                            {copiedId === msg.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span className="whitespace-nowrap">
                              {copiedId === msg.id ? copy.copied : copy.copy}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleShare(msg)}
                            aria-label="Share message"
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#968cb2] transition hover:bg-[#161126] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                          >
                            {sharedId === msg.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Share2 className="h-3.5 w-3.5" />
                            )}
                            <span className="whitespace-nowrap">
                              {sharedId === msg.id ? copy.shared : copy.share}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>

      {/* ChatGPT-style floating pill composer */}
      <div className="shrink-0 bg-gradient-to-t from-[#08070d] via-[#08070d]/95 to-transparent px-3 pb-3 pt-2 sm:px-6 lg:pb-5">
        <div className="mx-auto w-full max-w-3xl">
          {micError && (
            <p
              role="alert"
              className="mb-2 rounded-2xl border border-amber-500/30 bg-amber-950/35 px-3.5 py-2 text-xs text-amber-200"
            >
              {micError}
            </p>
          )}

          {/* Subtle language selector tucked above the pill */}
          <div className="mb-2 flex items-center justify-between px-1">
            <div
              role="group"
              aria-label="Response language"
              className="inline-flex items-center gap-0.5 rounded-full border border-[#221b36] bg-[#0e0b18]/90 p-0.5"
            >
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onChangeLanguage(lang.code)}
                  className={`min-h-[26px] whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium transition ${
                    language === lang.code
                      ? 'bg-violet-600/90 text-white'
                      : 'text-[#8c82a8] hover:text-white'
                  }`}
                >
                  {lang.code === 'en' ? 'EN' : lang.nativeLabel}
                </button>
              ))}
            </div>
          </div>

          {showDictationBar ? (
            <div
              role="status"
              aria-live="polite"
              aria-label={isTranscribing ? 'Transcribing voice message' : 'Recording voice message'}
              className="rounded-[28px] border border-violet-500/45 bg-[#120e1f] px-2.5 py-2 shadow-[0_0_28px_rgba(124,58,237,0.18)] animate-maheer-rise"
            >
              {liveDictationPreview && (
                <p
                  dir={detectTextDirection(liveDictationPreview, language)}
                  className={`mb-1.5 line-clamp-2 px-3 pt-1 text-[13px] text-[#e6dffb] ${detectScriptFontClass(
                    liveDictationPreview,
                    language
                  )}`}
                >
                  {liveDictationPreview}
                </p>
              )}

              <div className="flex min-h-[44px] items-center gap-2">
                {/* Circular Cancel (X) */}
                <button
                  type="button"
                  onClick={handleCancelDictation}
                  aria-label="Cancel voice dictation"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1e1831] text-[#cfc6ea] transition hover:bg-[#2a2244] hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <X className="h-4.5 w-4.5" />
                </button>

                {/* Live ChatGPT-style waveform + tabular timer */}
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-1">
                  {isTranscribing ? (
                    <div className="flex flex-1 items-center justify-center gap-2 text-xs font-medium text-violet-200">
                      <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                      <span>Transcribing…</span>
                    </div>
                  ) : (
                    <>
                      <div
                        aria-hidden="true"
                        className="flex h-7 flex-1 items-center justify-center gap-[3px] overflow-hidden"
                      >
                        {WAVE_BAR_MULTIPLIERS.map((mult, idx) => {
                          const dynamicScale =
                            audioLevel > 0.04
                              ? Math.min(1, 0.22 + audioLevel * mult * 1.15)
                              : undefined;
                          return (
                            <span
                              key={idx}
                              className={`w-[3px] rounded-full bg-gradient-to-t from-violet-500 to-fuchsia-200 transition-transform duration-100 ${
                                dynamicScale === undefined ? 'animate-maheer-wave' : ''
                              }`}
                              style={{
                                height: '24px',
                                transform:
                                  dynamicScale !== undefined
                                    ? `scaleY(${dynamicScale.toFixed(2)})`
                                    : undefined,
                                animationDelay: `${(idx % 6) * 0.09}s`,
                                animationDuration: `${0.68 + (idx % 4) * 0.14}s`,
                              }}
                            />
                          );
                        })}
                      </div>
                      <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-violet-200">
                        {formatTimer(elapsedSeconds)}
                      </span>
                    </>
                  )}
                </div>

                {/* Circular Confirm (checkmark) to place transcript in box */}
                {!isTranscribing && (
                  <button
                    type="button"
                    onClick={handleConfirmDictation}
                    aria-label="Done dictating"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#241c3c] text-white transition hover:bg-[#312650] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                  >
                    <Check className="h-4.5 w-4.5" />
                  </button>
                )}

                {/* Circular Send (up arrow) */}
                <button
                  type="button"
                  onClick={handleSendDictation}
                  disabled={isTranscribing}
                  aria-label="Send voice message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0b0814] transition hover:bg-violet-100 active:scale-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <ArrowUp className="h-4.5 w-4.5 stroke-[2.4]" />
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 rounded-[28px] border border-[#2a2244] bg-[#120e1f] px-3 py-2 shadow-[0_6px_28px_rgba(0,0,0,0.45)] transition focus-within:border-violet-500/60"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                dir={inputDir}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={copy.composerPlaceholder}
                aria-label="Message input"
                className={`max-h-[136px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] leading-6 text-white placeholder-[#7a7099] focus:outline-none ${inputScript}`}
              />

              <div className="flex shrink-0 items-center gap-1.5 pb-0.5">
                {/* Circular ChatGPT-style Microphone button */}
                <button
                  type="button"
                  onClick={handleStartDictation}
                  aria-label="Start voice dictation"
                  title="Dictate message"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#d1c8ec] transition hover:bg-[#1f1933] hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <Mic className="h-5 w-5" />
                </button>

                {/* Primary right action: Stop / Send (↑) / Voice Mode waveform */}
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    aria-label="Stop generating"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0b0814] transition hover:bg-violet-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : hasText ? (
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0b0814] transition hover:bg-violet-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                  >
                    <ArrowUp className="h-5 w-5 stroke-[2.4]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenVoiceChat}
                    aria-label={copy.voiceMode}
                    title={copy.voiceMode}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-[0_0_20px_rgba(147,51,234,0.45)] transition hover:from-violet-400 hover:to-purple-600 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                  >
                    <AudioLines className="h-5 w-5" />
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
