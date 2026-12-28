import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import {
  clearSessionCookie,
  createSessionToken,
  getSessionUserId,
  hashPassword,
  setSessionCookie,
  verifyMutationOrigin,
  verifyPassword,
} from './server/auth.ts';
import {
  buildSystemInstruction,
  createAudioClient,
  createGeminiClient,
  extractGeminiError,
  getCreatorIdentityReply,
  getSpeechLangCode,
  getStyleGuidance,
  getViewBoxForAspect,
  normalizeVoice,
} from './server/gemini.ts';
import {
  clearChatsForUser,
  createUser,
  deleteArtworkForUser,
  deleteChatForUser,
  findUserByEmail,
  findUserById,
  listArtworksForUser,
  listChatsForUser,
  saveArtworkForUser,
  saveChatForUser,
  toPublicUser,
  updateUserPreferences,
} from './server/store.ts';
import type { AspectRatio, ArtStyle, ChatMessage, ChatSession, LanguageCode, TaskMode } from './src/types.ts';
import { sanitizeSvgMarkup, validateEmail, validateName, validatePassword } from './src/utils/validation.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));
app.use('/api', verifyMutationOrigin);

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

// Auth schemas
const languageSchema = z.enum(['en', 'ur', 'hi']);
const voiceSchema = z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const modeSchema = z.enum(['chat', 'story', 'essay', 'code']);

const signupSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  preferredLanguage: languageSchema.optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
});

const preferencesSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  preferredLanguage: languageSchema.optional(),
  preferredVoice: voiceSchema.optional(),
  autoSpeakVoiceMode: z.boolean().optional(),
});

app.post('/api/auth/signup', (req: Request, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup details.' });
    return;
  }
  const { name, email, password, preferredLanguage } = parsed.data;
  const nameErr = validateName(name);
  const emailErr = validateEmail(email);
  const passErr = validatePassword(password, true);
  if (nameErr || emailErr || passErr) {
    res.status(400).json({ error: nameErr || emailErr || passErr });
    return;
  }
  if (findUserByEmail(email)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
    return;
  }
  const user = createUser({
    name,
    email,
    passwordHash: hashPassword(password),
    preferredLanguage,
  });
  const token = createSessionToken(user.id);
  setSessionCookie(res, token);
  res.status(201).json({ user: toPublicUser(user) });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }
  const { email, password } = parsed.data;
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Incorrect email or password.' });
    return;
  }
  const token = createSessionToken(user.id);
  setSessionCookie(res, token);
  res.json({ user: toPublicUser(user) });
});

app.post('/api/auth/google', (req: Request, res: Response) => {
  const googleSchema = z.object({
    preferredLanguage: languageSchema.optional(),
  });
  const parsed = googleSchema.safeParse(req.body);
  const preferredLanguage = parsed.success ? parsed.data.preferredLanguage : 'en';

  const googleEmail = 'user.google@maheer.ai';
  let user = findUserByEmail(googleEmail);
  if (!user) {
    user = createUser({
      name: 'Google User',
      email: googleEmail,
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      preferredLanguage,
    });
  }
  const token = createSessionToken(user.id);
  setSessionCookie(res, token);
  res.json({ user: toPublicUser(user) });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.json({ user: null });
    return;
  }
  const user = findUserById(userId);
  if (!user) {
    clearSessionCookie(res);
    res.json({ user: null });
    return;
  }
  res.json({ user: toPublicUser(user) });
});

app.patch('/api/auth/preferences', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Please sign in to save account preferences.' });
    return;
  }
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences payload.' });
    return;
  }
  const updated = updateUserPreferences(userId, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: toPublicUser(updated) });
});

// Chat persistence routes (authenticated users only; guests persist in browser localStorage)
const chatMessageSchema = z.object({
  id: z.string().min(1).max(80),
  role: z.enum(['user', 'assistant']),
  content: z.string().max(40000),
  language: languageSchema,
  mode: modeSchema,
  createdAt: z.string().max(40),
  error: z.boolean().optional(),
});

const chatSaveSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(80),
  language: languageSchema,
  mode: modeSchema,
  messages: z.array(chatMessageSchema).max(100),
  createdAt: z.string().max(40).optional(),
});

app.get('/api/chats', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  res.json({ chats: listChatsForUser(userId) });
});

app.post('/api/chats', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const parsed = chatSaveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat payload.' });
    return;
  }
  const saved = saveChatForUser(userId, {
    ...parsed.data,
    userId,
    messages: parsed.data.messages as ChatMessage[],
    createdAt: parsed.data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as ChatSession);
  res.status(201).json({ chat: saved });
});

app.put('/api/chats/:id', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const chatId = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(chatId)) {
    res.status(400).json({ error: 'Invalid chat ID.' });
    return;
  }
  const parsed = chatSaveSchema.safeParse({ ...req.body, id: chatId });
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat payload.' });
    return;
  }
  const saved = saveChatForUser(userId, {
    ...parsed.data,
    id: chatId,
    userId,
    messages: parsed.data.messages as ChatMessage[],
    createdAt: parsed.data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as ChatSession);
  res.json({ chat: saved });
});

app.delete('/api/chats/:id', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const chatId = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(chatId)) {
    res.status(400).json({ error: 'Invalid chat ID.' });
    return;
  }
  const deleted = deleteChatForUser(userId, chatId);
  if (!deleted) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/chats', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  clearChatsForUser(userId);
  res.json({ ok: true });
});

// Saved artworks
app.get('/api/art', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  res.json({ artworks: listArtworksForUser(userId) });
});

app.delete('/api/art/:id', (req: Request, res: Response) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const artId = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(artId)) {
    res.status(400).json({ error: 'Invalid artwork ID.' });
    return;
  }
  deleteArtworkForUser(userId, artId);
  res.json({ ok: true });
});

// Streaming multi-turn AI Chat via gemini-helium
const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(16000),
      })
    )
    .min(1)
    .max(30),
  language: languageSchema.default('en'),
  mode: modeSchema.default('chat'),
  fastVoice: z.boolean().optional(),
});

app.post('/api/chat', async (req: Request, res: Response) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid message.' });
    return;
  }

  const { messages, language, mode, fastVoice } = parsed.data;
  const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const creatorReply = getCreatorIdentityReply(latestUserMessage, language as LanguageCode);

  if (creatorReply) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'delta', text: creatorReply })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
    return;
  }

  const systemInstruction = buildSystemInstruction(
    language as LanguageCode,
    mode as TaskMode,
    Boolean(fastVoice)
  );

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  try {
    const ai = createGeminiClient();
    const input =
      messages.length === 1
        ? messages[0].content
        : messages.map((m) =>
            m.role === 'user'
              ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content }] }
              : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content }] }
          );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const stream = await ai.interactions.create({
      // gemini-3.5-flash-lite with minimal thinking disables reasoning overhead (~1s TTFT vs ~80s+ on gemini-helium)
      model: 'gemini-3.5-flash-lite',
      input,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: mode === 'code' ? 'low' : 'minimal',
      },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (clientClosed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
      }
    }

    if (!clientClosed) {
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    }
  } catch (err) {
    if (clientClosed) return;
    const { status, message } = extractGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.write(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`);
      res.end();
    }
  }
});

// Creative Studio generation (Stories, Essays, Code)
const studioRequestSchema = z.object({
  type: z.enum(['story', 'essay', 'code']),
  topic: z.string().min(3).max(2000),
  language: languageSchema.default('en'),
  tone: z.string().min(1).max(60).default('Balanced'),
  length: z.enum(['short', 'medium', 'detailed']).default('medium'),
  programmingLanguage: z.string().max(40).optional(),
});

app.post('/api/studio/generate', async (req: Request, res: Response) => {
  const parsed = studioRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a clear topic (at least 3 characters).' });
    return;
  }

  const { type, topic, language, tone, length, programmingLanguage } = parsed.data;
  const wordTarget = length === 'short' ? '250 words' : length === 'detailed' ? '900 words' : '500 words';

  let prompt = '';
  if (type === 'story') {
    prompt = `Write a ${tone.toLowerCase()} original story (around ${wordTarget}) about: ${topic}. Give it a compelling Markdown title.`;
  } else if (type === 'essay') {
    prompt = `Write a well-structured ${tone.toLowerCase()} essay (around ${wordTarget}) on: ${topic}. Include a clear title, introduction, subheadings, and conclusion.`;
  } else {
    const progLang = programmingLanguage?.trim() || 'TypeScript';
    const detail = length === 'short' ? 'concise' : length === 'detailed' ? 'comprehensive with edge-case handling' : 'clean production-ready';
    prompt = `Write ${detail} ${progLang} code for: ${topic}. Tone/style: ${tone}. Include fenced code block(s), concise usage notes, and key explanation points.`;
  }

  try {
    const ai = createGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: buildSystemInstruction(language as LanguageCode, type),
      generation_config: {
        thinking_level: type === 'code' ? 'low' : 'minimal',
      },
      store: false,
    });

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'No content was generated. Please refine your prompt and try again.' });
      return;
    }

    res.json({ content, prompt });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Art Studio (Vector Art + Art Direction powered by free-tier gemini-helium)
const artRequestSchema = z.object({
  prompt: z.string().min(3).max(800),
  style: z.enum(['geometric', 'minimal', 'atmospheric', 'editorial', 'architectural', 'botanical']).default('atmospheric'),
  aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3']).default('1:1'),
  language: languageSchema.default('en'),
});

app.post('/api/art/generate', async (req: Request, res: Response) => {
  const parsed = artRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Describe the artwork you want to create (at least 3 characters).' });
    return;
  }

  const { prompt, style, aspectRatio, language } = parsed.data;
  const { width, height } = getViewBoxForAspect(aspectRatio as AspectRatio);
  const styleNotes = getStyleGuidance(style as ArtStyle);

  const sysPrompt = [
    'You are an award-winning digital vector illustrator and art director.',
    'Generate a rich, visually stunning, multi-layered SVG vector artwork that faithfully depicts the user prompt.',
    `Output strictly valid JSON matching the schema. The svg string MUST start with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"> and end with </svg>.`,
    'Use rich <defs> with radialGradient and linearGradient fills, layered silhouettes, atmospheric depth, soft translucent shapes, crisp geometry, and harmonious colors inspired by the prompt (never plain empty rectangles or stick figures).',
    'NEVER include <script>, <foreignObject>, <image>, <style>, external URLs, or inline event handlers.',
    `Write title and artDirection in ${language === 'ur' ? 'Urdu' : language === 'hi' ? 'Hindi' : 'English'}.`,
  ].join('\n');

  try {
    const ai = createGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `Create an intricate ${style} vector illustration (${styleNotes}) depicting: "${prompt}". Canvas viewBox is 0 0 ${width} ${height}. Aim for 20-55 well-composed SVG shapes (paths, circles, polygons, ellipses, gradients) with refined lighting and depth.`,
      system_instruction: sysPrompt,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            artDirection: { type: 'string' },
            palette: {
              type: 'array',
              items: { type: 'string' },
            },
            svg: { type: 'string' },
          },
          required: ['title', 'artDirection', 'palette', 'svg'],
        },
      },
      store: false,
    });

    const rawJson = interaction.output_text?.trim() || '{}';
    const data = JSON.parse(rawJson) as {
      title?: string;
      artDirection?: string;
      palette?: string[];
      svg?: string;
    };

    const safeSvg = sanitizeSvgMarkup(data.svg || '');
    if (!safeSvg || safeSvg.length < 60) {
      res.status(502).json({ error: 'Could not compose valid vector artwork for this prompt. Please try a different description.' });
      return;
    }

    const palette = Array.isArray(data.palette)
      ? data.palette.filter((c) => /^#[0-9a-fA-F]{3,8}$/.test(c)).slice(0, 6)
      : ['#0f0d17', '#6d28d9', '#a855f7', '#e9d5ff'];

    const item = {
      id: `art_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      userId: getSessionUserId(req) || 'guest',
      prompt,
      title: (data.title || prompt.slice(0, 36)).slice(0, 80),
      artDirection: (data.artDirection || '').slice(0, 600),
      style: style as ArtStyle,
      aspectRatio: aspectRatio as AspectRatio,
      svg: safeSvg,
      palette,
      createdAt: new Date().toISOString(),
    };

    const userId = getSessionUserId(req);
    const saved = userId ? saveArtworkForUser(userId, item) : item;
    res.json({ artwork: saved });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Text-to-Speech via gemini-3.8-flash-lite-tts (audioAi on v1beta)
const ttsRequestSchema = z.object({
  text: z.string().min(1).max(2000),
  language: languageSchema.default('en'),
  voice: voiceSchema.optional(),
});

app.post('/api/tts', async (req: Request, res: Response) => {
  const parsed = ttsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid text to read aloud.' });
    return;
  }

  const { text, language, voice } = parsed.data;
  try {
    const audioAi = createAudioClient();
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, clear, articulate personal assistant',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: getSpeechLangCode(language as LanguageCode),
            voice: normalizeVoice(voice),
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Speech synthesis did not return audio.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Audio Transcription via gemini-3.5-transcribe (audioAi on v1beta)
const transcribeRequestSchema = z.object({
  audioBase64: z.string().min(20).max(8_000_000),
  mimeType: z.enum(['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4']).default('audio/webm'),
  language: languageSchema.default('en'),
});

app.post('/api/transcribe', async (req: Request, res: Response) => {
  const parsed = transcribeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid audio recording payload.' });
    return;
  }

  const { audioBase64, mimeType, language } = parsed.data;
  try {
    const audioAi = createAudioClient();
    const langHint =
      language === 'ur' ? 'Urdu (اردو)' : language === 'hi' ? 'Hindi (हिन्दी)' : 'English';
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType === 'audio/mp3' ? 'audio/mpeg' : mimeType,
        },
        {
          type: 'text',
          text: `Transcribe the spoken audio accurately. Expected language hint: ${langHint}. Return only the transcribed text.`,
        },
      ],
      store: false,
    });

    const text = interaction.output_text?.trim() || '';
    res.json({ text });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Serve frontend (Vite middleware in dev, static dist/ in prod)
async function startServer() {
  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Build output not found. Run npm run build.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MAHEER AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MAHEER AI server:', err);
  process.exit(1);
});
