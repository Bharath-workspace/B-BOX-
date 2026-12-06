import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';

interface TypingEffectProps {
  text: string;
  className?: string;
  speed?: number;
  onComplete?: () => void;
  delay?: number;
  style?: React.CSSProperties;
}

const TypingEffect: React.FC<TypingEffectProps> = ({ 
  text, 
  className = "", 
  speed = 24, 
  onComplete,
  delay = 0,
  style
}) => {
  const [displayedText, setDisplayedText] = useState("");
  const [isComplete, setIsComplete] = useState(false);
  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!text) {
      setDisplayedText("");
      setIsComplete(true);
      onCompleteRef.current?.();
      return;
    }

    let rafId: number | null = null;
    let delayTimer: ReturnType<typeof setTimeout> | null = null;

    const startTyping = () => {
      const startTime = performance.now();
      const charInterval = Math.max(8, speed);

      const frame = (now: number) => {
        const elapsed = now - startTime;
        const targetCount = Math.min(text.length, Math.max(1, Math.floor(elapsed / charInterval) + 1));
        setDisplayedText(text.slice(0, targetCount));

        if (targetCount < text.length) {
          rafId = requestAnimationFrame(frame);
        } else {
          setIsComplete(true);
          onCompleteRef.current?.();
        }
      };

      rafId = requestAnimationFrame(frame);
    };

    if (delay > 0) {
      delayTimer = setTimeout(startTyping, delay);
    } else {
      startTyping();
    }

    return () => {
      if (delayTimer) clearTimeout(delayTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [text, speed, delay]);

  return (
    <span className={className} style={style}>
      {displayedText}
      {!isComplete && (
        <motion.span
          animate={{ opacity: [0, 1, 0] }}
          transition={{ repeat: Infinity, duration: 0.7 }}
          className="inline-block w-[2px] h-[0.8em] bg-blue-600 dark:bg-blue-400 ml-1 translate-y-[0.1em]"
        />
      )}
    </span>
  );
};

export default TypingEffect;
