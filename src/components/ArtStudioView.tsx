import React, { useState } from 'react';
import { Download, Loader2, Trash2 } from 'lucide-react';
import type { AspectRatio, ArtStyle, ArtworkItem, LanguageCode } from '../types';
import { generateArtwork } from '../utils/api';
import { svgToDataUrl } from '../utils/validation';

interface ArtStudioViewProps {
  language: LanguageCode;
  artworks: ArtworkItem[];
  onArtworkCreated: (item: ArtworkItem) => void;
  onArtworkDeleted: (id: string) => void;
}

const STYLES: Array<{ id: ArtStyle; label: string }> = [
  { id: 'atmospheric', label: 'Atmospheric' },
  { id: 'geometric', label: 'Geometric' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'architectural', label: 'Architectural' },
  { id: 'botanical', label: 'Botanical' },
];

const ASPECTS: Array<{ id: AspectRatio; label: string }> = [
  { id: '1:1', label: '1:1' },
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '4:3', label: '4:3' },
];

export const ArtStudioView: React.FC<ArtStudioViewProps> = ({
  language,
  artworks,
  onArtworkCreated,
  onArtworkDeleted,
}) => {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<ArtStyle>('atmospheric');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ArtworkItem | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = prompt.trim();
    if (trimmed.length < 3) {
      setError('Describe the scene you want to illustrate (at least 3 characters).');
      return;
    }

    setLoading(true);
    try {
      const item = await generateArtwork({ prompt: trimmed, style, aspectRatio, language });
      onArtworkCreated(item);
      setSelected(item);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Artwork generation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const downloadSvg = (item: ArtworkItem) => {
    const blob = new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'maheer-art'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng = (item: ArtworkItem) => {
    const img = new Image();
    const dataUrl = svgToDataUrl(item.svg);
    if (!dataUrl) return;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = item.aspectRatio === '16:9' ? 1280 : item.aspectRatio === '9:16' ? 720 : 1024;
      canvas.height = item.aspectRatio === '16:9' ? 720 : item.aspectRatio === '9:16' ? 1280 : item.aspectRatio === '4:3' ? 768 : 1024;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'maheer-art'}.png`;
      a.click();
    };
    img.src = dataUrl;
  };

  const active = selected || artworks[0] || null;

  return (
    <div className="h-full overflow-y-auto bg-[#08070d] px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pt-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-1.5">
          <h1 className="font-display text-2xl font-semibold text-white sm:text-3xl">Art Studio</h1>
          <p className="text-sm text-[#a69cbf]">
            Generate downloadable SVG and PNG vector illustrations from any prompt. Photorealistic raster generation can be enabled later by selecting a billing-enabled Gemini key in Settings &gt; Secrets.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleGenerate}
            noValidate
            className="space-y-5 rounded-3xl border border-[#241d3a] bg-[#0f0c19] p-5 sm:p-6 lg:col-span-5"
          >
            <div>
              <label htmlFor="art-prompt" className="mb-1.5 block text-xs font-medium text-[#c5bce0]">
                Artwork Prompt
              </label>
              <textarea
                id="art-prompt"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Moonlit mountain peaks reflected in a calm purple lake with drifting mist…"
                className="w-full rounded-xl border border-[#2b2345] bg-[#090710] px-3.5 py-3 text-sm text-white placeholder-[#685e85] transition focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['Moonlit purple mountains', 'Minimal geometric lotus', 'Twilight crescent skyline'].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setPrompt(sample)}
                    className="min-h-[30px] whitespace-nowrap rounded-lg border border-[#251e3c] bg-[#130f21] px-2.5 text-[11px] text-[#afa4cc] transition hover:border-violet-500/50 hover:text-white"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#c5bce0]">Visual Style</span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyle(s.id)}
                    className={`min-h-[38px] whitespace-nowrap rounded-xl border px-2 text-xs font-medium transition ${
                      style === s.id
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-[#251e3c] bg-[#090710] text-[#9b91b8] hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[#c5bce0]">Aspect Ratio</span>
              <div className="grid grid-cols-4 gap-1.5">
                {ASPECTS.map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setAspectRatio(ar.id)}
                    className={`min-h-[38px] whitespace-nowrap rounded-xl border text-xs font-medium transition ${
                      aspectRatio === ar.id
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-[#251e3c] bg-[#090710] text-[#9b91b8] hover:text-white'
                    }`}
                  >
                    {ar.label}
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
              disabled={loading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 text-sm font-semibold text-white transition hover:from-violet-500 hover:to-purple-500 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Composing Artwork…</span>
                </>
              ) : (
                <span>Generate Artwork</span>
              )}
            </button>
          </form>

          {/* Preview canvas */}
          <section className="flex flex-col rounded-3xl border border-[#241d3a] bg-[#0f0c19] p-5 sm:p-6 lg:col-span-7">
            {loading ? (
              <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-3 text-sm text-[#a69cbf]">
                <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
                <p>Designing layered vector composition…</p>
              </div>
            ) : active ? (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-2xl border border-[#282042] bg-[#07060b]">
                  <img
                    src={svgToDataUrl(active.svg)}
                    alt={active.title}
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-[420px] w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg font-semibold text-white">{active.title}</h2>
                    <p className="mt-1 text-xs text-[#9187ad]">
                      {active.style} · {active.aspectRatio}
                    </p>
                    {active.artDirection && (
                      <p className="mt-2 text-sm leading-relaxed text-[#bdb3d8]">{active.artDirection}</p>
                    )}
                    {active.palette.length > 0 && (
                      <div className="mt-3 flex items-center gap-2">
                        {active.palette.map((hex) => (
                          <span
                            key={hex}
                            title={hex}
                            className="h-5 w-5 rounded-full ring-1 ring-white/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadPng(active)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 text-xs font-medium text-white transition hover:bg-violet-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadSvg(active)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2c2447] bg-[#141022] px-3.5 text-xs font-medium text-[#ddd5f5] transition hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>SVG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onArtworkDeleted(active.id);
                        if (selected?.id === active.id) setSelected(null);
                      }}
                      aria-label={`Delete artwork ${active.title}`}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2c2447] text-[#9b91b8] transition hover:border-rose-500/40 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-[#b7add1]">Your canvas is ready</p>
                <p className="mt-1 max-w-xs text-xs text-[#796f94]">
                  Describe any scene, emblem, poster, or abstract mood to generate clean, scalable vector art.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Gallery */}
        {artworks.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-base font-semibold text-white">Saved Gallery</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {artworks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`group overflow-hidden rounded-2xl border bg-[#0f0c19] text-left transition ${
                    active?.id === item.id ? 'border-violet-500' : 'border-[#241d3a] hover:border-violet-500/45'
                  }`}
                >
                  <div className="aspect-square overflow-hidden bg-[#07060b]">
                    <img
                      src={svgToDataUrl(item.svg)}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="px-3 py-2.5">
                    <p className="truncate text-xs font-medium text-white">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#8b81a8]">
                      {item.style} · {item.aspectRatio}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
