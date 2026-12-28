import React, { useState } from 'react';
import { Download, LogOut, User, X } from 'lucide-react';
import type { LanguageCode, UserProfile, VoiceName } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { LANGUAGES } from '../utils/i18n';

interface SettingsModalProps {
  open: boolean;
  user: UserProfile | null;
  language: LanguageCode;
  voice: VoiceName;
  autoSpeakVoiceMode: boolean;
  onClose: () => void;
  onUpdatePreferences: (updates: {
    language?: LanguageCode;
    voice?: VoiceName;
    autoSpeakVoiceMode?: boolean;
  }) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const VOICES: Array<{ id: VoiceName; desc: string }> = [
  { id: 'Kore', desc: 'Balanced & clear' },
  { id: 'Puck', desc: 'Warm & lively' },
  { id: 'Charon', desc: 'Calm & deep' },
  { id: 'Fenrir', desc: 'Confident & crisp' },
  { id: 'Zephyr', desc: 'Soft & airy' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  user,
  language,
  voice,
  autoSpeakVoiceMode,
  onClose,
  onUpdatePreferences,
  onOpenAuth,
  onLogout,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-[#2a2244] bg-[#0f0c19] p-6 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">Account &amp; Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#9b91b8] transition hover:bg-[#1a142d] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Account block */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#251e3c] bg-[#090710] p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-600/25 text-violet-200">
                <User className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {user ? user.name : 'Guest Session'}
                </p>
                <p className="truncate text-xs text-[#8f85ac]">
                  {user ? user.email : 'History stored on this device'}
                </p>
              </div>
            </div>
            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#2b2345] px-3 text-xs font-medium text-[#d5cdf0] transition hover:border-rose-500/40 hover:text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[38px] shrink-0 rounded-xl bg-violet-600 px-3.5 text-xs font-semibold text-white transition hover:bg-violet-500"
              >
                Sign In
              </button>
            )}
          </div>

          {/* Language */}
          <div>
            <span className="mb-2 block text-xs font-medium text-[#c5bce0]">Default Language</span>
            <div className="grid grid-cols-3 gap-1.5">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onUpdatePreferences({ language: lang.code })}
                  className={`min-h-[40px] whitespace-nowrap rounded-xl border text-xs font-medium transition ${
                    language === lang.code
                      ? 'border-violet-500 bg-violet-600/20 text-white'
                      : 'border-[#251e3c] bg-[#090710] text-[#9b91b8] hover:text-white'
                  }`}
                >
                  {lang.nativeLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Voice selector */}
          <div>
            <label htmlFor="settings-voice" className="mb-2 block text-xs font-medium text-[#c5bce0]">
              Text-to-Speech Voice
            </label>
            <select
              id="settings-voice"
              value={voice}
              onChange={(e) => onUpdatePreferences({ voice: e.target.value as VoiceName })}
              className="min-h-[44px] w-full rounded-xl border border-[#2b2345] bg-[#090710] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} — {v.desc}
                </option>
              ))}
            </select>
          </div>

          {/* Auto-speak */}
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#251e3c] bg-[#090710] px-4 py-2.5">
            <span className="text-sm text-[#ddd5f5]">Auto-speak replies in Voice Chat</span>
            <input
              type="checkbox"
              checked={autoSpeakVoiceMode}
              onChange={(e) => onUpdatePreferences({ autoSpeakVoiceMode: e.target.checked })}
              className="h-4 w-4 accent-violet-500"
            />
          </label>

          {/* Install app (Android / iOS) */}
          {!isInstalled && (isInstallable || isIOS) && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => (isInstallable ? install() : setShowIOSGuide((s) => !s))}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-4 text-sm font-semibold text-white transition hover:from-violet-500 hover:to-purple-500"
              >
                <Download className="h-4 w-4" />
                <span>Install MAHEER AI App</span>
              </button>
              {showIOSGuide && (
                <p className="rounded-xl border border-[#2a2244] bg-[#090710] px-3.5 py-2.5 text-xs leading-relaxed text-[#bdb3d8]">
                  Tap the <strong>Share</strong> button in Safari, then choose <strong>Add to Home Screen</strong>.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
