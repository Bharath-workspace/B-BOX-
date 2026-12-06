import React from 'react';
import { MultiStageProgress, ProgressStageItem } from './chat/MultiStageProgress';

interface SmartThinkingPlaceholderProps {
  mode: 'general' | 'coding' | 'creative' | 'research' | 'image' | 'video';
  userPrompt?: string;
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  stages?: ProgressStageItem[];
  compact?: boolean;
  title?: string;
}

export const SmartThinkingPlaceholder: React.FC<SmartThinkingPlaceholderProps> = ({
  mode,
  userPrompt,
  theme = 'dark',
  uiStyle = 'glass',
  stages,
  compact,
  title
}) => {
  return (
    <MultiStageProgress
      mode={mode}
      userPrompt={userPrompt}
      theme={theme}
      uiStyle={uiStyle}
      stages={stages}
      compact={compact}
      title={title}
    />
  );
};

export default SmartThinkingPlaceholder;
