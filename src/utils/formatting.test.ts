import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveChatTitle,
  detectScriptFontClass,
  detectTextDirection,
  groupChatsByDate,
  parseInlineTokens,
  parseMarkdownBlocks,
  stripMarkdownForSpeech,
} from './formatting';
import { sanitizeSvgMarkup, validateEmail, validateName, validatePassword } from './validation';
import type { ChatSession } from '../types';

test('detectTextDirection handles Urdu RTL and English/Hindi LTR', () => {
  assert.equal(detectTextDirection('سلام دنیا', 'en'), 'rtl');
  assert.equal(detectTextDirection('नमस्ते दुनिया', 'en'), 'ltr');
  assert.equal(detectTextDirection('Hello world', 'en'), 'ltr');
  assert.equal(detectTextDirection('', 'ur'), 'rtl');
  assert.equal(detectScriptFontClass('یہ اردو ہے'), 'font-urdu');
  assert.equal(detectScriptFontClass('यह हिंदी है'), 'font-hindi');
});

test('deriveChatTitle cleans whitespace and truncates cleanly', () => {
  assert.equal(deriveChatTitle('   Explain   quantum computing  '), 'Explain quantum computing');
  assert.equal(deriveChatTitle('', 'story'), 'New Story');
  const long = 'Write a very detailed comprehensive guide to building mobile applications';
  const result = deriveChatTitle(long);
  assert.ok(result.endsWith('…'));
  assert.ok(result.length <= 43);
});

test('parseMarkdownBlocks parses headings, code blocks, lists, and paragraphs', () => {
  const input = [
    '# Title',
    '',
    'Hello **world** with `code`.',
    '',
    '```ts',
    'const x = 1;',
    '```',
    '',
    '- First',
    '- Second',
  ].join('\n');

  const blocks = parseMarkdownBlocks(input);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'code');
  if (blocks[2].type === 'code') {
    assert.equal(blocks[2].language, 'ts');
    assert.equal(blocks[2].code, 'const x = 1;');
  }
  assert.equal(blocks[3].type, 'list');
});

test('parseInlineTokens blocks unsafe javascript links', () => {
  const safe = parseInlineTokens('Visit [Docs](https://example.com)');
  assert.ok(safe.some((t) => t.type === 'link' && t.href === 'https://example.com'));

  const unsafe = parseInlineTokens('Bad [Click](javascript:alert(1))');
  assert.ok(!unsafe.some((t) => t.type === 'link'));
});

test('stripMarkdownForSpeech removes code fences and symbols', () => {
  const speech = stripMarkdownForSpeech('**Hello** ```js\nconst a=1;\n``` [link](https://a.com)');
  assert.equal(speech.includes('const a=1'), false);
  assert.equal(speech.includes('Hello'), true);
  assert.equal(speech.includes('link'), true);
});

test('groupChatsByDate groups sessions accurately', () => {
  const now = new Date('2026-12-27T15:00:00Z');
  const makeChat = (id: string, updatedAt: string): ChatSession => ({
    id,
    userId: 'u1',
    title: id,
    language: 'en',
    mode: 'chat',
    messages: [],
    createdAt: updatedAt,
    updatedAt,
  });
  const groups = groupChatsByDate(
    [
      makeChat('today', '2026-12-27T12:00:00Z'),
      makeChat('yesterday', '2026-12-26T10:00:00Z'),
      makeChat('earlier', '2026-12-01T10:00:00Z'),
    ],
    now
  );
  assert.deepEqual(
    groups.map((g) => g.label),
    ['Today', 'Yesterday', 'Earlier']
  );
});

test('validation helpers reject bad email, password, and names', () => {
  assert.ok(validateEmail(''));
  assert.ok(validateEmail('not-an-email'));
  assert.equal(validateEmail('user@example.com'), null);
  assert.ok(validatePassword('short', true));
  assert.equal(validatePassword('StrongPass1', true), null);
  assert.ok(validateName('A'));
  assert.equal(validateName('Maheer'), null);
});

test('sanitizeSvgMarkup strips script, event handlers, and external links', () => {
  const dirty =
    '<svg viewBox="0 0 100 100"><script>alert(1)</script><rect width="100" height="100" onclick="evil()" fill="#000"/><a href="https://evil.com"><circle cx="50" cy="50" r="20"/></a><use href="#shape"/></svg>';
  const clean = sanitizeSvgMarkup(dirty);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('https://evil.com'), false);
  assert.equal(clean.includes('xmlns="http://www.w3.org/2000/svg"'), true);
  assert.equal(clean.includes('href="#shape"'), true);
});
