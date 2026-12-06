import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';

export interface TypingGlowBinding {
  wrapperProps: {
    'data-focused': string;
    'data-typing': string;
    style: React.CSSProperties;
  };
  inputProps: {
    onFocus: () => void;
    onBlur: () => void;
    onKeyUp: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
    onClick: (e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  };
  triggerTypingGlow: (el?: HTMLInputElement | HTMLTextAreaElement | null, textLength?: number) => void;
}

export function useTypingGlow(): TypingGlowBinding {
  const [isFocused, setIsFocused] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [glowX, setGlowX] = useState<number>(50);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const updateGlowPosition = useCallback((el?: HTMLInputElement | HTMLTextAreaElement | null, fallbackLength?: number) => {
    if (el && typeof el.selectionStart === 'number') {
      const len = el.value?.length || 1;
      const ratio = Math.min(1, Math.max(0, el.selectionStart / Math.max(12, len)));
      const clampedX = 16 + ratio * 68; // keeps glow centered neatly along the bar width
      setGlowX(Math.round(clampedX));
    } else if (typeof fallbackLength === 'number') {
      const ratio = Math.min(1, Math.max(0, fallbackLength / 60));
      setGlowX(Math.round(20 + ratio * 60));
    }
  }, []);

  const triggerTypingGlow = useCallback((el?: HTMLInputElement | HTMLTextAreaElement | null, textLength?: number) => {
    setIsTyping(true);
    updateGlowPosition(el, textLength);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setIsTyping(false);
    }, 520);
  }, [updateGlowPosition]);

  const onFocus = useCallback(() => {
    setIsFocused(true);
  }, []);

  const onBlur = useCallback(() => {
    setIsFocused(false);
    setIsTyping(false);
    setGlowX(50);
  }, []);

  const onKeyUp = useCallback((e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter' || e.key === ' ') {
      triggerTypingGlow(target);
    } else {
      updateGlowPosition(target);
    }
  }, [triggerTypingGlow, updateGlowPosition]);

  const onClick = useCallback((e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    updateGlowPosition(e.currentTarget);
  }, [updateGlowPosition]);

  const wrapperProps = useMemo(() => ({
    'data-focused': isFocused ? 'true' : 'false',
    'data-typing': isTyping ? 'true' : 'false',
    style: {
      '--glow-x': `${glowX}%`,
      '--glow-y': '50%',
    } as React.CSSProperties,
  }), [isFocused, isTyping, glowX]);

  const inputProps = useMemo(() => ({
    onFocus,
    onBlur,
    onKeyUp,
    onClick,
  }), [onFocus, onBlur, onKeyUp, onClick]);

  return useMemo(() => ({
    wrapperProps,
    inputProps,
    triggerTypingGlow,
  }), [wrapperProps, inputProps, triggerTypingGlow]);
}
