import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  FileText,
  Loader2,
  MessageSquarePlus,
  Share2,
  Square,
  Volume2,
} from 'lucide-react';
import type { LanguageCode } from '../types';
import { generateStudioContent } from '../utils/api';
import { LANGUAGES } from '../utils/i18n';
import { STUDIO_BANNER_SRC } from './MaheerLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface CreateStudioViewProps {
  language: LanguageCode;
  speakingId: string | null;
  ttsLoadingId: string | null;
  onSaveToHistory: (params: {
    title: string;
    mode: 'story' | 'essay' | 'code';
    language: LanguageCode;
    prompt: string;
    content: string;
    openAfter: boolean;
  }) => void;
  onSpeakText: (id: string, text: string, lang: LanguageCode) => void;
}

const TONES: Record<'story' | 'essay' | 'code', string[]> = {
  story: ['Cinematic', 'Warm', 'Mystery', 'Sci-Fi', 'Inspiring', 'Poetic'],
  essay: ['Academic', 'Persuasive', 'Simple', 'Analytical'],
  code: ['Modular', 'Beginner', 'Performant'],
};

const CODE_LANGUAGES = ['TypeScript', 'JavaScript', 'Python', 'Kotlin', 'Java', 'HTML/CSS', 'C++', 'SQL'];

export const CreateStudioView: React.FC<CreateStudioViewProps> = ({
  language,
  speakingId,
  ttsLoadingId,
  onSaveToHistory,
  onSpeakText,
}) => {
  const [type, setType] = useState<'story' | 'essay' | 'code'>('story');
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(language);
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState(TONES.story[0]);
  const [length, setLength] = useState<'short' | 'medium' | 'detailed'>('medium');
  const [progLang, setProgLang] = useState('TypeScript');
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<{ content: string; prompt: string; mode: 'story' | 'essay' | 'code'; lang: LanguageCode } | null>(null);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);

  const handleModeChange = (next: 'story' | 'essay' | 'code') => {
    setType(next);
    setTone(TONES[next][0]);
    setError(null);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = topic.trim();
    if (trimmed.length < 3) {
      setError('Enter a topic or prompt with at least 3 characters.');
      return;
    }

    setGenerating(true);
    try {
      const res = await generateStudioContent({
        type,
        topic: trimmed,
        language: selectedLang,
        tone,
        length,
        programmingLanguage: type === 'code' ? progLang : undefined,
      });
      setResult({ content: res.content, prompt: trimmed, mode: type, lang: selectedLang });
      onSaveToHistory({
        title: trimmed.slice(0, 42),
        mode: type,
        language: selectedLang,
        prompt: trimmed,
        content: res.content,
        openAfter: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    if (!result) return;
    const shareText = `${result.content}\n\n— MAHEER AI`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'MAHEER AI Creation', text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    } catch {
      // Canceled
    }
  };

  const studioSpeechId = 'studio-result';
  const isSpeaking = speakingId === studioSpeechId;
  const isLoadingAudio = ttsLoadingId === studioSpeechId;

  return (
    <div className="h-full overflow-y-auto bg-[#08070d] px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pt-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Banner header */}
        <header className="relative overflow-hidden rounded-3xl border border-[#251e3c] bg-[#0f0c19] p-6 sm:p-8">
          <img
            src={STUDIO_BANNER_SRC}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090710]/92 via-[#090710]/70 to-transparent"
          />
          <div className="relative z-10 max-w-xl">
            <h1 className="font-display text-2xl font-semibold text-white sm:text-3xl">
              Creative Studio
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#bdb3d8]">
              Generate original stories, structured essays, and clean production code in English, Urdu, or Hindi.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls column */}
          <form
            onSubmit={handleGenerate}
            noValidate
            className="space-y-5 rounded-3xl border border-[#241d3a] bg-[#0f0c19] p-5 sm:p-6 lg:col-span-5"
          >
            {/* Mode tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#090710] p-1">
              <button
                type="button"
                onClick={() => handleModeChange('story')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition ${
                  type === 'story' ? 'bg-violet-600 text-white' : 'text-[#9d93b8] hover:text-white'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Story</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('essay')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition ${
                  type === 'essay' ? 'bg-violet-600 text-white' : 'text-[#9d93b8] hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Essay</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('code')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition ${
                  type === 'code' ? 'bg-violet-600 text-white' : 'text-[#9d93b8] hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Code</span>
              </button>
            </div>

            <div>
              <label htmlFor="studio-topic" className="mb-1.5 block text-xs font-medium text-[#c5bce0]">
                {type === 'story'
                  ? 'Story Idea'
                  : type === 'essay'
                    ? 'Essay Topic'
                    : 'What should the code do?'}
              </label>
              <textarea
                id="studio-topic"
                rows={4}
                dir={selectedLang === 'ur' ? 'rtl' : 'ltr'}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={
                  type === 'story'
                    ? 'A quiet tea shop in Islamabad that remembers travelers’ dreams…'
                    : type === 'essay'
                      ? 'The impact of solar energy on growing cities'
                      : 'A responsive Kotlin Jetpack Compose login screen with validation'
                }
                className={`w-full rounded-xl border border-[#2b2345] bg-[#090710] px-3.5 py-3 text-sm text-white placeholder-[#685e85] transition focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30 ${
                  selectedLang === 'ur' ? 'font-urdu leading-loose' : ''
                }`}
              />
            </div>

            {/* Language */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#c5bce0]">Output Language</span>
              <div className="grid grid-cols-3 gap-1.5">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setSelectedLang(lang.code)}
                    className={`min-h-[40px] whitespace-nowrap rounded-xl border text-xs font-medium transition ${
                      selectedLang === lang.code
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-[#251e3c] bg-[#090710] text-[#9b91b8] hover:text-white'
                    }`}
                  >
                    {lang.nativeLabel}
                  </button>
                ))}
              </div>
            </div>

            {type === 'code' && (
              <div>
                <label htmlFor="studio-prog-lang" className="mb-1.5 block text-xs font-medium text-[#c5bce0]">
                  Programming Language
                </label>
                <select
                  id="studio-prog-lang"
                  value={progLang}
                  onChange={(e) => setProgLang(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#2b2345] bg-[#090710] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {CODE_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Tone */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#c5bce0]">Style &amp; Tone</span>
              <div className="grid grid-cols-3 gap-1.5">
                {TONES[type].map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTone(item)}
                    className={`min-h-[38px] whitespace-nowrap rounded-xl border px-2 text-xs font-medium transition ${
                      tone === item
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-[#251e3c] bg-[#090710] text-[#9b91b8] hover:text-white'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {/* Length */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#c5bce0]">Length</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['short', 'medium', 'detailed'] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setLength(len)}
                    className={`min-h-[38px] whitespace-nowrap rounded-xl border text-xs font-medium capitalize transition ${
                      length === len
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-[#251e3c] bg-[#090710] text-[#9b91b8] hover:text-white'
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={generating}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 text-sm font-semibold text-white transition hover:from-violet-500 hover:to-purple-500 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating…</span>
                </>
              ) : (
                <span>Generate {type === 'story' ? 'Story' : type === 'essay' ? 'Essay' : 'Code'}</span>
              )}
            </button>
          </form>

          {/* Output column */}
          <section className="flex min-h-[360px] flex-col rounded-3xl border border-[#241d3a] bg-[#0f0c19] p-5 sm:p-6 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#201a35] pb-3.5">
              <h2 className="font-display text-base font-semibold text-white">Output</h2>
              {result && (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSpeakText(studioSpeechId, result.content, result.lang)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#b1a7cc] transition hover:bg-[#1a142d] hover:text-white"
                  >
                    {isLoadingAudio ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isSpeaking ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#b1a7cc] transition hover:bg-[#1a142d] hover:text-white"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#b1a7cc] transition hover:bg-[#1a142d] hover:text-white"
                  >
                    {shared ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
                    <span>{shared ? 'Shared' : 'Share'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveToHistory({
                        title: result.prompt.slice(0, 42),
                        mode: result.mode,
                        language: result.lang,
                        prompt: result.prompt,
                        content: result.content,
                        openAfter: true,
                      })
                    }
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-violet-600/20 px-3 text-xs font-medium text-violet-200 transition hover:bg-violet-600/35 hover:text-white"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span className="whitespace-nowrap">Open in Chat</span>
                  </button>
                </div>
              )}
            </div>

            {generating ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-sm text-[#a499bf]">
                <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
                <p>Crafting your {type}…</p>
              </div>
            ) : result ? (
              <div className="flex-1 overflow-y-auto pr-1">
                <MarkdownRenderer content={result.content} language={result.lang} />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                <p className="text-sm font-medium text-[#b7add1]">Ready when you are</p>
                <p className="mt-1 max-w-xs text-xs text-[#796f94]">
                  Choose Story, Essay, or Code, describe your idea, and your draft will appear here and save to History.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
