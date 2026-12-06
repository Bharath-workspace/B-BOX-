import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import StreamRenderer, { injectBlinkingCursor } from '../StreamRenderer';

interface RichMarkdownRendererProps {
  content: string;
  theme?: 'light' | 'dark';
  isStreaming?: boolean;
  compact?: boolean;
  className?: string;
}

const InlineCodeBlock: React.FC<{
  code: string;
  language: string;
  isDark: boolean;
  compact?: boolean;
}> = ({ code, language, isDark, compact }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className={`my-2.5 rounded-xl border overflow-hidden ${
        isDark
          ? 'bg-[#070a10] border-white/[0.1] text-slate-200'
          : 'bg-slate-900 border-slate-800 text-slate-100'
      }`}
    >
      <div
        className={`flex items-center justify-between px-3 py-1.5 border-b text-[11px] ${
          isDark ? 'border-white/[0.08] bg-white/[0.03]' : 'border-slate-800 bg-slate-950/60'
        }`}
      >
        <span className="font-mono uppercase tracking-wider text-slate-400 text-[10px]">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          style={{ fontFamily: 'var(--font-main)' }}
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={`overflow-x-auto custom-scrollbar font-mono leading-relaxed ${compact ? 'p-2.5 text-[11.5px]' : 'p-3.5 text-[12.5px]'}`}>
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const RichMarkdownRenderer: React.FC<RichMarkdownRendererProps> = ({
  content,
  theme = 'dark',
  isStreaming = false,
  compact = false,
  className = ''
}) => {
  const isDark = theme === 'dark';

  const components = useMemo(() => ({
    p: ({ children }: any) => (
      <p className={`${compact ? 'mb-2.5 text-[13px]' : 'mb-3.5 text-[15px]'} last:mb-0 leading-relaxed`}>
        {injectBlinkingCursor(children, theme)}
      </p>
    ),
    h1: ({ children }: any) => (
      <h1 className={`${compact ? 'text-[16px] mt-4 mb-2' : 'text-xl mt-6 mb-3'} font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
        {injectBlinkingCursor(children, theme)}
      </h1>
    ),
    h2: ({ children }: any) => (
      <h2 className={`${compact ? 'text-[14.5px] mt-3.5 mb-1.5' : 'text-lg mt-5 mb-2.5'} font-bold tracking-tight ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
        {injectBlinkingCursor(children, theme)}
      </h2>
    ),
    h3: ({ children }: any) => (
      <h3 className={`${compact ? 'text-[13.5px] mt-3 mb-1' : 'text-base mt-4 mb-2'} font-semibold tracking-tight ${isDark ? 'text-blue-300' : 'text-blue-700'}`}>
        {injectBlinkingCursor(children, theme)}
      </h3>
    ),
    ul: ({ children }: any) => (
      <ul className={`list-none ${compact ? 'space-y-1.5 mb-2.5 ml-1' : 'space-y-2 mb-3.5 ml-1.5'}`}>
        {children}
      </ul>
    ),
    ol: ({ children }: any) => (
      <ol className={`list-decimal ${compact ? 'space-y-1.5 mb-2.5 ml-4 text-[13px]' : 'space-y-2 mb-3.5 ml-5 text-[15px]'}`}>
        {children}
      </ol>
    ),
    li: ({ children }: any) => (
      <li className="flex gap-2.5 items-start leading-relaxed">
        <span className={`mt-2 w-1.5 h-1.5 rounded-full shrink-0 ${isDark ? 'bg-blue-400/70' : 'bg-blue-500'}`} />
        <span className="flex-1 min-w-0">{injectBlinkingCursor(children, theme)}</span>
      </li>
    ),
    strong: ({ children }: any) => (
      <strong className={`font-semibold ${isDark ? 'text-blue-300' : 'text-blue-700'}`}>
        {injectBlinkingCursor(children, theme)}
      </strong>
    ),
    em: ({ children }: any) => (
      <em className={`italic ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
        {injectBlinkingCursor(children, theme)}
      </em>
    ),
    blockquote: ({ children }: any) => (
      <blockquote
        className={`border-l-2 pl-3 py-1.5 my-2.5 rounded-r-lg ${
          isDark
            ? 'border-blue-400/50 bg-blue-500/[0.06] text-slate-200'
            : 'border-blue-500 bg-blue-50 text-slate-700'
        }`}
      >
        {injectBlinkingCursor(children, theme)}
      </blockquote>
    ),
    hr: () => (
      <hr className={`my-4 border-t ${isDark ? 'border-white/[0.1]' : 'border-slate-200'}`} />
    ),
    a: ({ href, children }: any) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`underline underline-offset-2 font-medium ${isDark ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-700'}`}
      >
        {children}
      </a>
    ),
    table: ({ children }: any) => (
      <div className={`my-3 overflow-x-auto rounded-xl border ${isDark ? 'border-white/[0.1]' : 'border-slate-200'}`}>
        <table className="w-full text-left border-collapse text-[12px]">{children}</table>
      </div>
    ),
    thead: ({ children }: any) => (
      <thead className={isDark ? 'bg-white/[0.05] text-slate-200' : 'bg-slate-100 text-slate-800'}>
        {children}
      </thead>
    ),
    th: ({ children }: any) => (
      <th className={`px-3 py-2 font-semibold border-b ${isDark ? 'border-white/[0.1]' : 'border-slate-200'}`}>
        {children}
      </th>
    ),
    td: ({ children }: any) => (
      <td className={`px-3 py-2 border-b ${isDark ? 'border-white/[0.06] text-slate-300' : 'border-slate-100 text-slate-700'}`}>
        {children}
      </td>
    ),
    pre: ({ children }: any) => <>{children}</>,
    code: ({ node, className: codeClassName, children }: any) => {
      const text = String(children || '').replace(/\s*\uE000BBOX_CURSOR\uE000\s*/g, '');
      const match = /language-([^\s]+)/.exec(codeClassName || '');
      const isInlineCode = !codeClassName && !text.includes('\n') &&
        (!node?.position || node.position.start.line === node.position.end.line);

      if (isInlineCode) {
        return (
          <code
            className={`px-1.5 py-0.5 rounded-md font-mono text-[0.88em] ${
              isDark ? 'bg-white/[0.08] text-blue-300' : 'bg-slate-100 text-blue-700'
            }`}
          >
            {text}
          </code>
        );
      }
      return (
        <InlineCodeBlock
          code={text.replace(/\n$/, '')}
          language={match?.[1] || 'text'}
          isDark={isDark}
          compact={compact}
        />
      );
    }
  }), [theme, isDark, compact]);

  if (!content && !isStreaming) return null;

  return (
    <div
      className={`markdown-body leading-relaxed ${isDark ? 'text-slate-100' : 'text-slate-800'} ${className}`}
      style={{ fontFamily: 'var(--font-main)' }}
    >
      <StreamRenderer text={content} isStreaming={isStreaming}>
        {(displayedText) => (
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
            {displayedText}
          </ReactMarkdown>
        )}
      </StreamRenderer>
    </div>
  );
};

export default RichMarkdownRenderer;
