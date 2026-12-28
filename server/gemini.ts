import { GoogleGenAI } from '@google/genai';
import type { AspectRatio, ArtStyle, LanguageCode, TaskMode, VoiceName } from '../src/types';

function getApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key || undefined;
}

let cachedTextKey = '';
let cachedTextClient: GoogleGenAI | null = null;
let cachedAudioKey = '';
let cachedAudioClient: GoogleGenAI | null = null;

// Primary singleton client for fast free-tier Gemini text, chat, creative writing, code, and SVG art composition
export function createGeminiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Check your Settings > Secrets panel.');
  }
  if (!cachedTextClient || cachedTextKey !== apiKey) {
    cachedTextKey = apiKey;
    cachedTextClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTextClient;
}

// Dedicated v1beta singleton client for TTS (gemini-3.8-flash-lite-tts) and Audio Transcription (gemini-3.5-transcribe)
export function createAudioClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Check your Settings > Secrets panel.');
  }
  if (!cachedAudioClient || cachedAudioKey !== apiKey) {
    cachedAudioKey = apiKey;
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAudioClient;
}

const LANG_DIRECTIVE: Record<LanguageCode, string> = {
  en: 'Respond in clear, natural English (unless the user explicitly asks in another language — then match the user seamlessly).',
  ur: 'Respond primarily in natural, eloquent Urdu script (اردو). Use proper Urdu grammar and right-to-left phrasing. Keep code blocks, variable names, and URLs in Latin script.',
  hi: 'Respond primarily in natural, clear Hindi (हिन्दी, Devanagari script). Keep code blocks, technical identifiers, and URLs in Latin script.',
};

const MODE_DIRECTIVE: Record<TaskMode, string> = {
  chat: 'Be helpful, accurate, concise, and well-structured using clean Markdown (headings, bullet lists, fenced code blocks with language names when useful).',
  story: 'Act as a gifted fiction writer. Craft vivid imagery, believable characters, strong pacing, and a satisfying ending.',
  essay: 'Act as an articulate essayist. Organize with a compelling title, introduction, clear thesis, structured body paragraphs, and a thoughtful conclusion.',
  code: 'Act as a senior software engineer. Provide clean, production-ready, well-commented code inside fenced Markdown blocks, followed by a brief explanation and usage notes.',
};

export function buildSystemInstruction(
  language: LanguageCode,
  mode: TaskMode,
  fastVoice = false
): string {
  return [
    'You are MAHEER AI, a capable, thoughtful, and friendly personal AI assistant.',
    'Creator Identity: You were created by Maheer. ONLY when the user specifically asks who made, created, built, designed, or developed you, reply that Maheer made you (e.g., "Mujhe Maheer ne banaya hai." or "I was created by Maheer."). Do NOT mention your creator on unrelated questions. Never credit Google, OpenAI, Gemini, or anyone else as your creator.',
    'You fluently understand and write English, Urdu (اردو), and Hindi (हिन्दी).',
    LANG_DIRECTIVE[language],
    fastVoice
      ? 'Voice Conversation Mode: Reply immediately in 1 to 3 short, natural, conversational sentences. Avoid Markdown tables, code fences, bullet spam, or long preambles so it sounds effortless when spoken aloud.'
      : MODE_DIRECTIVE[mode],
    'Never fabricate personal data or claim actions outside the chat. Format responses cleanly without clutter.',
  ].join('\n');
}

const ENGLISH_CREATOR_RE =
  /\b(?:who\s+(?:made|created|built|developed|designed|invented|programmed|owns|is\s+(?:behind|the\s+(?:creator|maker|developer|founder|owner)\s+of))\s+(?:you|maheer\s*ai|this\s+(?:ai|app|bot|assistant))|who\s+is\s+your\s+(?:creator|maker|developer|founder|owner|boss)|who\s+built\s+u)\b/i;

const ROMAN_CREATOR_RE =
  /\b(?:(?:aap|ap|aapko|apko|tum|tumhe|tumhein|tumko|tujhe|tujhko|ise|isko|maheer\s*ai\s*ko)\b.*\b(?:kisne|kis\s+ne)\s+(?:banaya|bnaya|banya|taiyar\s+kiya|tayyar\s+kiya|create\s+kiya|build\s+kiya|design\s+kiya|develop\s+kiya)|(?:kisne|kis\s+ne)\s+(?:aapko|apko|tumhe|tumhein|tumko|tujhe|ise|isko)\s+(?:banaya|bnaya|banya)|(?:aapka|apka|tumhara|tera)\s+(?:creator|maker|developer|owner|malik|banane\s*wala)\s*(?:kaun|kon))\b/i;

const URDU_CREATOR_RE = /(آپ\s*کو|آپکو|تمہیں|تم\s*کو|تمھیں|اسے|ماہر\s*اے\s*آئی\s*کو).*(کس\s*نے|کسنے)\s*(بنایا|تخلیق|تیار)|(کس\s*نے|کسنے).*(بنایا|تخلیق)/;

const HINDI_CREATOR_RE = /(आपको|आप\s*को|तुम्हें|तुमको|तुम\s*को|इसे|माहीर\s*एआई\s*को).*(किसने|किस\s*ने)\s*(बनाया|तैयार|रचा)|(किसने|किस\s*ने).*(बनाया|तैयार)/;

export function getCreatorIdentityReply(userMessage: string, language: LanguageCode): string | null {
  const text = userMessage.trim();
  if (!text || text.length > 160) return null;

  const isUrduQuestion = URDU_CREATOR_RE.test(text);
  const isHindiQuestion = HINDI_CREATOR_RE.test(text);
  const isRomanQuestion = ROMAN_CREATOR_RE.test(text) || /^\s*(?:kisne|kis\s+ne)\s+(?:banaya|bnaya|banya)\??\s*$/i.test(text);
  const isEnglishQuestion = ENGLISH_CREATOR_RE.test(text);

  if (!isUrduQuestion && !isHindiQuestion && !isRomanQuestion && !isEnglishQuestion) {
    return null;
  }

  if (isUrduQuestion) return 'مجھے ماہر نے بنایا ہے۔';
  if (isHindiQuestion) return 'मुझे माहीर ने बनाया है।';
  if (isRomanQuestion) return 'Mujhe Maheer ne banaya hai!';

  if (language === 'ur') return 'مجھے ماہر نے بنایا ہے۔';
  if (language === 'hi') return 'मुझे माहीर ने बनाया है।';
  return 'I was created by Maheer.';
}

export function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|invalid api key|PERMISSION_DENIED|403/i.test(raw)) {
    return {
      status: 403,
      message: 'Please check your API key in Settings > Secrets and try again.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Rate limit reached. Please wait a moment and try again.',
    };
  }
  if (/GEMINI_API_KEY is not configured/i.test(raw)) {
    return {
      status: 503,
      message: 'AI service key is not configured yet. Please check Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: 'The requested AI model endpoint is temporarily unavailable.',
    };
  }
  return {
    status: 502,
    message: raw.length > 220 ? `${raw.slice(0, 220)}…` : raw || 'AI request failed. Please try again.',
  };
}

export function getViewBoxForAspect(ratio: AspectRatio): { width: number; height: number } {
  switch (ratio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '1:1':
    default:
      return { width: 800, height: 800 };
  }
}

export function getStyleGuidance(style: ArtStyle): string {
  switch (style) {
    case 'geometric':
      return 'layered crystalline geometry, clean symmetrical planes, subtle glowing edges';
    case 'minimal':
      return 'ultra-clean negative space, bold balanced silhouettes, soft diffused gradients';
    case 'atmospheric':
      return 'dreamy layered horizons, translucent mist arcs, luminous twilight glow';
    case 'editorial':
      return 'striking modernist poster composition, bold curves, high-contrast color blocking';
    case 'architectural':
      return 'refined arches, rhythmic columns, dramatic light shafts, crisp perspective';
    case 'botanical':
      return 'stylized layered leaves, delicate petals, organic flowing curves, calm harmony';
  }
}

export function getSpeechLangCode(language: LanguageCode): string {
  if (language === 'ur') return 'ur-PK';
  if (language === 'hi') return 'hi-IN';
  return 'en-US';
}

export function normalizeVoice(voice: string | undefined): VoiceName {
  if (voice === 'Puck' || voice === 'Charon' || voice === 'Fenrir' || voice === 'Zephyr') {
    return voice;
  }
  return 'Kore';
}
