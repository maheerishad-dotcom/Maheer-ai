import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { LanguageCode } from '../types';
import {
  detectScriptFontClass,
  detectTextDirection,
  parseInlineTokens,
  parseMarkdownBlocks,
} from '../utils/formatting';

interface MarkdownRendererProps {
  content: string;
  language?: LanguageCode;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some restricted contexts
    }
  };

  return (
    <div dir="ltr" className="my-3 overflow-hidden rounded-xl border border-[#2a2244] bg-[#0b0912]">
      <div className="flex items-center justify-between border-b border-[#211b36] bg-[#120e1e] px-3.5 py-2 text-xs text-violet-200/75">
        <span className="font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${language} code`}
          className="inline-flex min-h-[28px] items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-violet-200/80 transition hover:bg-violet-500/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span className="whitespace-nowrap">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-[#ece8f8]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const InlineContent: React.FC<{ text: string }> = ({ text }) => {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === 'bold') {
          return (
            <strong key={i} className="font-semibold text-white">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em key={i} className="italic text-violet-100/95">
              {tok.value}
            </em>
          );
        }
        if (tok.type === 'code') {
          return (
            <code
              key={i}
              dir="ltr"
              className="mx-0.5 inline-block rounded bg-[#1d1731] px-1.5 py-0.5 font-mono text-[0.86em] text-violet-200"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'link') {
          return (
            <a
              key={i}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-violet-300 underline decoration-violet-400/50 underline-offset-2 transition hover:text-violet-200"
            >
              {tok.label}
            </a>
          );
        }
        return <React.Fragment key={i}>{tok.value}</React.Fragment>;
      })}
    </>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, language = 'en' }) => {
  const dir = detectTextDirection(content, language);
  const scriptClass = detectScriptFontClass(content, language);
  const blocks = parseMarkdownBlocks(content);

  return (
    <div dir={dir} className={`space-y-2.5 text-[15px] leading-7 text-[#e7e2f3] ${scriptClass}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return <CodeBlock key={idx} language={block.language} code={block.code} />;
        }
        if (block.type === 'hr') {
          return <hr key={idx} className="my-4 border-[#272040]" />;
        }
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h2 key={idx} className="pt-1 font-display text-xl font-semibold text-white">
                <InlineContent text={block.content} />
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3 key={idx} className="pt-1 font-display text-lg font-semibold text-white">
                <InlineContent text={block.content} />
              </h3>
            );
          }
          return (
            <h4 key={idx} className="pt-1 text-base font-semibold text-violet-100">
              <InlineContent text={block.content} />
            </h4>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote
              key={idx}
              className="rounded-xl border border-[#2c2348] bg-[#130f21] px-4 py-2.5 text-violet-100/90"
            >
              <InlineContent text={block.content} />
            </blockquote>
          );
        }
        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={idx}
              className={`space-y-1.5 ${dir === 'rtl' ? 'pr-5' : 'pl-5'} ${
                block.ordered ? 'list-decimal' : 'list-disc'
              } marker:text-violet-400`}
            >
              {block.items.map((item, j) => (
                <li key={j} className="pl-1">
                  <InlineContent text={item} />
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap break-words">
            <InlineContent text={block.content} />
          </p>
        );
      })}
    </div>
  );
};
