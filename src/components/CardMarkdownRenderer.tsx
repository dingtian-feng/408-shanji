import React from 'react';
import katex from 'katex';
import hljs from 'highlight.js/lib/core';
import cLang from 'highlight.js/lib/languages/c';
import cppLang from 'highlight.js/lib/languages/cpp';
import pythonLang from 'highlight.js/lib/languages/python';

hljs.registerLanguage('c', cLang);
hljs.registerLanguage('cpp', cppLang);
hljs.registerLanguage('python', pythonLang);

interface CardMarkdownRendererProps {
  content: string;
  revealedClozes?: Record<string, boolean>;
  revealAllClozes?: boolean;
  onToggleCloze?: (clozeKey: string) => void;
  className?: string;
  compact?: boolean;
}

function renderKatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return expr;
  }
}

function highlightCodeHtml(code: string, lang?: string): string {
  const normalized = (lang || 'c').toLowerCase();
  if (hljs.getLanguage(normalized)) {
    return hljs.highlight(code, { language: normalized, ignoreIllegals: true }).value;
  }
  return hljs.highlightAuto(code).value;
}

function renderInlinePlainSegments(text: string, keyPrefix: string): React.ReactNode[] {
  const pattern = /(\$[^$\n]+?\$|`[^`\n]+?`|\*\*[^*\n]+?\*\*)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('$') && token.endsWith('$')) {
      const expr = token.slice(1, -1);
      const html = renderKatexHtml(expr, false);
      parts.push(
        <span
          key={`${keyPrefix}-m-${idx++}`}
          className="align-baseline"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="mx-0.5 rounded px-1.5 py-0.5 font-mono text-[0.87em] bg-[#F4F4F5] text-[#18181B] border border-[#E5E7EB]/80 dark:bg-[#22242A] dark:text-[#EAEAEF] dark:border-[#27272A]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong
          key={`${keyPrefix}-b-${idx++}`}
          className="font-semibold text-[#18181B] dark:text-[#EAEAEF]"
        >
          {renderInlinePlainSegments(token.slice(2, -2), `${keyPrefix}-b-${idx}`)}
        </strong>,
      );
    }
    lastIdx = pattern.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

export const CardMarkdownRenderer: React.FC<CardMarkdownRendererProps> = ({
  content,
  revealedClozes = {},
  revealAllClozes = false,
  onToggleCloze,
  className = '',
  compact = false,
}) => {
  const renderInlineWithCloze = (text: string, keyPrefix: string): React.ReactNode[] => {
    const clozeRegex = /\{\{c(\d+)::([\s\S]*?)\}\}/g;
    const nodes: React.ReactNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    let occurIdx = 0;

    while ((match = clozeRegex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        nodes.push(
          ...renderInlinePlainSegments(
            text.slice(lastIdx, match.index),
            `${keyPrefix}-p-${occurIdx}`,
          ),
        );
      }

      const num = match[1];
      const answer = match[2];
      const clozeKey = `c${num}-${occurIdx}`;
      const isRevealed = Boolean(revealAllClozes || revealedClozes[clozeKey]);

      nodes.push(
        <button
          key={`${keyPrefix}-clz-${clozeKey}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCloze?.(clozeKey);
          }}
          aria-expanded={isRevealed}
          aria-label={isRevealed ? `隐藏填空 ${num}` : `揭晓填空 ${num}`}
          className={`inline-flex items-center gap-1 mx-1 my-0.5 px-2 py-0.5 rounded-md border text-left align-baseline transition-colors duration-150 cursor-pointer select-none ${
            isRevealed
              ? 'bg-[#F4F4F5] border-[#D4D4D8] text-[#18181B] dark:bg-[#22242A] dark:border-[#3F3F46] dark:text-[#EAEAEF]'
              : 'bg-[#FFFFFF] border-[#CBD5E1] text-[#1E293B] hover:bg-[#F7F7F8] dark:bg-[#191B1F] dark:border-[#3F3F46] dark:text-[#CBD5E1]'
          }`}
        >
          <span className="font-mono text-[11px] text-[#71717A]">
            {num}
          </span>
          {isRevealed ? (
            <span className="font-medium underline decoration-[#CBD5E1] dark:decoration-[#52525B] underline-offset-4">
              {renderInlinePlainSegments(answer, `${keyPrefix}-clzans-${occurIdx}`)}
            </span>
          ) : (
            <span className="text-[13px] text-[#71717A] tracking-wide">
              [ 填空 ]
            </span>
          )}
        </button>,
      );

      occurIdx += 1;
      lastIdx = clozeRegex.lastIndex;
    }

    if (lastIdx < text.length) {
      nodes.push(
        ...renderInlinePlainSegments(text.slice(lastIdx), `${keyPrefix}-tail`),
      );
    }
    return nodes;
  };

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 1. Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      const codeText = codeLines.join('\n');
      const highlighted = highlightCodeHtml(codeText, lang);
      blocks.push(
        <div
          key={`blk-${blocks.length}`}
          className="my-3 rounded-xl border border-[#E5E7EB] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#111214] overflow-hidden"
        >
          <div className="px-3.5 py-1.5 border-b border-[#E5E7EB] dark:border-[#27272A] text-[11px] font-mono text-[#71717A]">
            {lang ? lang.toUpperCase() : 'CODE'}
          </div>
          <pre className="code-block-pre p-3.5 m-0 text-[#18181B] dark:text-[#EAEAEF]">
            <code
              className="hljs"
              dangerouslySetInnerHTML={{ __html: highlighted }}
            />
          </pre>
        </div>,
      );
      continue;
    }

    // 2. Display math block $$...$$
    if (line.trim().startsWith('$$')) {
      let mathBody = line.trim().slice(2);
      if (mathBody.endsWith('$$') && mathBody.length > 2) {
        mathBody = mathBody.slice(0, -2);
        i += 1;
      } else {
        const mathLines: string[] = [];
        if (mathBody.length > 0) mathLines.push(mathBody);
        i += 1;
        while (i < lines.length) {
          const cur = lines[i];
          if (cur.trim().endsWith('$$')) {
            const before = cur.trim().slice(0, -2);
            if (before) mathLines.push(before);
            i += 1;
            break;
          }
          mathLines.push(cur);
          i += 1;
        }
        mathBody = mathLines.join('\n');
      }
      const html = renderKatexHtml(mathBody, true);
      blocks.push(
        <div
          key={`blk-${blocks.length}`}
          className="my-2.5 overflow-x-auto max-w-full rounded-xl border border-[#E5E7EB]/80 dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#141518] px-3 py-1.5"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
      continue;
    }

    // 3. Markdown Table
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith('|') &&
      lines[i + 1].includes('---')
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={`blk-${blocks.length}`}
          className="my-3 overflow-x-auto rounded-xl border border-[#E5E7EB] dark:border-[#27272A]"
        >
          <table className="w-full text-left border-collapse text-[13px] tabular-nums">
            <thead>
              <tr className="bg-[#F7F7F8] dark:bg-[#141518] border-b border-[#E5E7EB] dark:border-[#27272A]">
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-3 py-2 font-semibold text-[#18181B] dark:text-[#EAEAEF] whitespace-nowrap"
                  >
                    {renderInlineWithCloze(h, `th-${blocks.length}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#27272A]">
              {rows.map((r, ri) => (
                <tr key={ri} className="bg-[#FFFFFF] dark:bg-[#191B1F]">
                  {r.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-3 py-2 text-[#3F3F46] dark:text-[#D4D4D8] align-top"
                    >
                      {renderInlineWithCloze(cell, `td-${blocks.length}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // 4. Empty line
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // 5. List
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const isOrdered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        i += 1;
      }
      const ListTag = isOrdered ? 'ol' : 'ul';
      blocks.push(
        <ListTag
          key={`blk-${blocks.length}`}
          className={`my-2 pl-5 space-y-1.5 ${
            isOrdered ? 'list-decimal' : 'list-disc'
          } text-[#18181B] dark:text-[#EAEAEF]`}
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineWithCloze(item, `li-${blocks.length}-${idx}`)}
            </li>
          ))}
        </ListTag>,
      );
      continue;
    }

    // 6. Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !lines[i].trim().startsWith('|') &&
      !/^\s*([-*]|\d+\.)\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }

    blocks.push(
      <p
        key={`blk-${blocks.length}`}
        className={compact ? 'leading-snug' : 'my-2 leading-relaxed'}
      >
        {paraLines.map((pl, pIdx) => (
          <React.Fragment key={pIdx}>
            {pIdx > 0 && <br />}
            {renderInlineWithCloze(pl, `p-${blocks.length}-${pIdx}`)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return (
    <div
      className={`text-[15px] text-[#18181B] dark:text-[#EAEAEF] break-words ${className}`}
    >
      {blocks}
    </div>
  );
};
