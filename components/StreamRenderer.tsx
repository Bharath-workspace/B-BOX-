import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';

export const BBOX_CURSOR_SENTINEL = '\uE000BBOX_CURSOR\uE000';

interface StreamRendererProps {
  text: string;
  isStreaming: boolean;
  speed?: number;
  children: (displayedText: string) => React.ReactNode;
}

/**
 * Prevents partial unclosed Markdown bold/italic markers from flashing as literal `**`
 * during rapid token streaming, while keeping fenced/inline code untouched.
 */
function sanitizePartialMarkdownForStream(raw: string): string {
  if (!raw) return raw;
  const fenceMatches = raw.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    return raw;
  }

  const lastParaBreak = raw.lastIndexOf('\n\n');
  const prefix = lastParaBreak >= 0 ? raw.slice(0, lastParaBreak + 2) : '';
  const tail = lastParaBreak >= 0 ? raw.slice(lastParaBreak + 2) : raw;

  // Strip inline code spans before counting emphasis markers
  const withoutInlineCode = tail.replace(/`[^`]*`/g, '');
  const boldCount = (withoutInlineCode.match(/\*\*/g) || []).length;
  if (boldCount % 2 === 1) {
    // Only auto-close if there is actual text after the last `**`
    const lastIdx = tail.lastIndexOf('**');
    if (lastIdx >= 0 && tail.slice(lastIdx + 2).trim().length > 0) {
      return `${prefix}${tail}**`;
    }
  }
  return raw;
}

// Utility to recursively find the cursor sentinel and replace it with a smooth blue cursor
export const injectBlinkingCursor = (children: React.ReactNode, theme: 'light' | 'dark' = 'dark'): React.ReactNode => {
  const cursorSpan = (
    <motion.span
      key="blinking-cursor-span"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 0] }}
      transition={{ repeat: Infinity, duration: 0.8 }}
      className={`inline-block w-2 h-4.5 min-w-[8px] ml-1 align-middle rounded-[2px] ${theme === 'dark' ? 'bg-blue-400' : 'bg-blue-600'}`}
      aria-hidden="true"
    />
  );

  if (typeof children === 'string') {
    const tokenRegex = /\s*(?:\uE000BBOX_CURSOR\uE000|__BLINKING_CURSOR__|__blinking_cursor__)/i;
    if (tokenRegex.test(children)) {
      const parts = children.split(tokenRegex);
      return (
        <React.Fragment key="blinking-cursor-frag">
          {parts[0]}
          {cursorSpan}
          {parts.slice(1).join('')}
        </React.Fragment>
      );
    }
    return children;
  }

  if (React.isValidElement(children)) {
    const props = children.props as any;
    if (props && 'children' in props) {
      return React.cloneElement(children, {
        ...props,
        children: injectBlinkingCursor(props.children, theme)
      } as any);
    }
  }

  if (Array.isArray(children)) {
    return children.map((child, index) => {
      if (React.isValidElement(child)) {
        const existingKey = child.key;
        const childProps = child.props as any;
        return React.cloneElement(
          child as React.ReactElement,
          {
            key: existingKey != null ? existingKey : `stream-child-${index}`,
            children: childProps && 'children' in childProps
              ? injectBlinkingCursor(childProps.children, theme)
              : undefined
          } as any
        );
      }
      return (
        <React.Fragment key={`stream-txt-${index}`}>
          {injectBlinkingCursor(child, theme)}
        </React.Fragment>
      );
    });
  }

  return children;
};

const StreamRenderer: React.FC<StreamRendererProps> = ({
  text,
  isStreaming = false,
  children
}) => {
  const [displayedText, setDisplayedText] = useState(text);
  const textRef = useRef(text);
  const displayedLenRef = useRef(text.length);
  const isStreamingRef = useRef(isStreaming);
  const rafRef = useRef<number | null>(null);

  textRef.current = text;
  isStreamingRef.current = isStreaming;

  useEffect(() => {
    if (!isStreaming) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      displayedLenRef.current = text.length;
      setDisplayedText(text);
      return;
    }

    const tick = () => {
      const target = textRef.current;
      const curLen = displayedLenRef.current;

      if (!isStreamingRef.current) {
        displayedLenRef.current = target.length;
        setDisplayedText(target);
        rafRef.current = null;
        return;
      }

      if (curLen < target.length) {
        const remaining = target.length - curLen;
        const step =
          remaining > 220
            ? Math.ceil(remaining * 0.45)
            : remaining > 60
              ? Math.ceil(remaining * 0.30)
              : remaining > 14
                ? Math.ceil(remaining * 0.24)
                : Math.max(2, remaining);

        const nextLen = Math.min(target.length, curLen + step);
        displayedLenRef.current = nextLen;
        setDisplayedText(target.slice(0, nextLen));
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isStreaming]);

  useEffect(() => {
    if (!isStreaming) {
      displayedLenRef.current = text.length;
      setDisplayedText(text);
    }
  }, [text, isStreaming]);

  const isCurrentlyTyping = isStreaming || displayedText.length < text.length;
  const safeRendered = isCurrentlyTyping ? sanitizePartialMarkdownForStream(displayedText) : displayedText;
  // Pad sentinel with a space so adjacent closing ** delimiters are never broken in CommonMark parsing
  const finalOutput = isCurrentlyTyping ? `${safeRendered} ${BBOX_CURSOR_SENTINEL}` : safeRendered;

  return <>{children(finalOutput)}</>;
};

export default StreamRenderer;
