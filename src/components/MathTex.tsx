import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTexProps {
  latex: string;
  block?: boolean;
  className?: string;
}

export const MathTex: React.FC<MathTexProps> = ({ latex, block = false, className = '' }) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode: block,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return latex;
    }
  }, [latex, block]);

  if (block) {
    return (
      <div
        className={`katex-block overflow-x-auto max-w-full ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`inline-block align-baseline ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

/**
 * Renders prose containing inline $...$ or display $$...$$ math blocks cleanly.
 */
export const RichMathText: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const parts = useMemo(() => {
    const tokens: { type: 'text' | 'inline' | 'block'; value: string }[] = [];
    let i = 0;
    while (i < text.length) {
      if (text[i] === '$' && text[i + 1] === '$') {
        const end = text.indexOf('$$', i + 2);
        if (end !== -1) {
          tokens.push({ type: 'block', value: text.slice(i + 2, end) });
          i = end + 2;
          continue;
        }
      }
      if (text[i] === '$') {
        const end = text.indexOf('$', i + 1);
        if (end !== -1) {
          tokens.push({ type: 'inline', value: text.slice(i + 1, end) });
          i = end + 1;
          continue;
        }
      }
      const nextDollar = text.indexOf('$', i);
      if (nextDollar === -1) {
        tokens.push({ type: 'text', value: text.slice(i) });
        break;
      } else {
        tokens.push({ type: 'text', value: text.slice(i, nextDollar) });
        i = nextDollar;
      }
    }
    return tokens;
  }, [text]);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.type === 'block') {
          return <MathTex key={idx} latex={part.value} block />;
        }
        if (part.type === 'inline') {
          return <MathTex key={idx} latex={part.value} />;
        }
        return <React.Fragment key={idx}>{part.value}</React.Fragment>;
      })}
    </span>
  );
};
