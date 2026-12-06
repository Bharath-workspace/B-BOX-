import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Image, Camera, FileText } from 'lucide-react';
import { SkillMode } from '../types';

// Authentic, modern camera logo tailored to B-BOX app theme using standard Lucide design
export const CameraLogo: React.FC<{ className?: string }> = ({ className = "" }) => (
  <Camera className={className} />
);

interface UploadScreenProps {
  isOpen: boolean;
  onClose: () => void;
  onCameraClick: () => void;
  onGalleryClick: () => void;
  onFileClick: () => void;
  cameraError?: boolean;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  mode?: SkillMode;
}

export const UploadScreen: React.FC<UploadScreenProps> = ({
  isOpen,
  onClose,
  onCameraClick,
  onGalleryClick,
  onFileClick,
  cameraError,
  theme,
  uiStyle = 'glass',
  mode = SkillMode.GENERAL
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  // Config styles according to the mode
  const getThemeConfig = () => {
    switch (mode) {
      case SkillMode.CODING:
        return {
          textColor: isDark ? 'text-white' : 'text-slate-900',
          subtitleColor: isDark ? 'text-sky-200/75' : 'text-slate-600',
          containerBg: isDark ? 'bg-[#080a0f]' : 'bg-white',
          outerBg: isDark ? 'bg-[#000000]' : 'bg-gradient-to-br from-[#eff6ff] via-[#f8fafc] to-[#e0f2fe]',
          cardBg: isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-100 hover:border-sky-100',
          iconContainerBg: isDark ? 'bg-sky-500/15 border border-sky-400/20' : 'bg-[#e0f1ff] border border-sky-200/60',
          iconColor: 'text-sky-500',
          backBtnBg: isDark ? 'bg-[#0d0f15] hover:bg-[#141821] text-slate-300 border-white/10' : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200',
          cardHoverShadow: 'hover:shadow-[0_20px_40px_rgba(14,165,233,0.12)]'
        };
      case SkillMode.CREATIVE:
        return {
          textColor: isDark ? 'text-white' : 'text-slate-900',
          subtitleColor: isDark ? 'text-emerald-200/75' : 'text-slate-600',
          containerBg: isDark ? 'bg-[#080a0f]' : 'bg-white',
          outerBg: isDark ? 'bg-[#000000]' : 'bg-gradient-to-br from-[#f0fdf4] via-[#fbfbfb] to-[#dcfce7]/60',
          cardBg: isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-100 hover:border-emerald-100',
          iconContainerBg: isDark ? 'bg-emerald-500/15 border border-emerald-400/20' : 'bg-[#e7f9ee] border border-emerald-200/60',
          iconColor: 'text-emerald-500',
          backBtnBg: isDark ? 'bg-[#0d0f15] hover:bg-[#141821] text-slate-300 border-white/10' : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200',
          cardHoverShadow: 'hover:shadow-[0_20px_40px_rgba(16,185,129,0.12)]'
        };
      case SkillMode.RESEARCH:
        return {
          textColor: isDark ? 'text-white' : 'text-slate-900',
          subtitleColor: isDark ? 'text-pink-200/75' : 'text-slate-600',
          containerBg: isDark ? 'bg-[#080a0f]' : 'bg-white',
          outerBg: isDark ? 'bg-[#000000]' : 'bg-gradient-to-br from-[#fdf2f8] via-[#fafafa] to-[#fce7f3]/60',
          cardBg: isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-100 hover:border-pink-100',
          iconContainerBg: isDark ? 'bg-pink-500/15 border border-pink-400/20' : 'bg-[#fdf2f8] border border-pink-200/60',
          iconColor: 'text-pink-500',
          backBtnBg: isDark ? 'bg-[#0d0f15] hover:bg-[#141821] text-slate-300 border-white/10' : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200',
          cardHoverShadow: 'hover:shadow-[0_20px_40px_rgba(244,63,94,0.12)]'
        };
      case SkillMode.GENERAL:
      default:
        return {
          textColor: isDark ? 'text-white' : 'text-slate-900',
          subtitleColor: isDark ? 'text-slate-300' : 'text-slate-600',
          containerBg: isDark ? 'bg-[#080a0f]' : 'bg-white',
          outerBg: isDark ? 'bg-[#000000]' : 'bg-gradient-to-br from-blue-50/60 via-slate-50/50 to-blue-100/40',
          cardBg: isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-100 hover:border-blue-100',
          iconContainerBg: isDark ? 'bg-blue-500/15 border border-blue-400/20' : 'bg-[#eef2ff] border border-blue-200/60',
          iconColor: 'text-blue-500',
          backBtnBg: isDark ? 'bg-[#0d0f15] hover:bg-[#141821] text-slate-300 border-white/10' : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200',
          cardHoverShadow: 'hover:shadow-[0_20px_40px_rgba(59,130,246,0.12)]'
        };
    }
  };

  const config = getThemeConfig();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="upload-screen-container"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-8 transition-colors duration-200 ${
            isGlass
              ? (isDark ? 'bg-black/65 backdrop-blur-lg' : 'bg-slate-900/20 backdrop-blur-lg')
              : config.outerBg
          }`}
          onClick={onClose}
        >
          {/* Main Rounded Modal Container */}
          <motion.div
            initial={{ scale: 0.96, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 18, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-5xl rounded-[32px] sm:rounded-[36px] p-6 sm:p-12 md:p-14 transition-all duration-200 ${
              isGlass
                ? 'glass-panel-elevated'
                : `shadow-[0_24px_70px_rgba(0,0,0,0.08)] border ${isDark ? 'border-white/10' : 'border-slate-100'} ${config.containerBg}`
            }`}
          >
            {/* Back Button */}
            <div className="absolute top-6 left-6 sm:top-10 sm:left-10 z-[110]">
              <button
                onClick={onClose}
                className={`w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-2xl transition-all active:scale-95 duration-200 cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : `shadow-sm border ${config.backBtnBg}`
                }`}
                aria-label="Back to chat"
              >
                <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
            </div>

            {/* Three Columns Option Structure */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 mt-12 sm:mt-14">
              {/* Option 1: Gallery Card */}
              <motion.button
                onClick={onGalleryClick}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.98 }}
                className={`group flex flex-col items-center text-center p-6 sm:p-10 rounded-[28px] transition-all cursor-pointer ${
                  isGlass
                    ? 'glass-card glass-surface'
                    : `border ${config.cardBg} ${config.cardHoverShadow}`
                }`}
              >
                <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center mb-6 transition-all duration-300 ${config.iconContainerBg} group-hover:scale-105`}>
                  <Image className={`w-9 h-9 sm:w-11 sm:h-11 ${config.iconColor} transition-transform duration-300 group-hover:scale-110`} />
                </div>
                <h3 className={`text-xl sm:text-2xl font-bold mb-3 ${config.textColor}`}>Gallery</h3>
                <p className={`text-xs sm:text-sm leading-relaxed max-w-[200px] ${config.subtitleColor}`}>
                  Choose images or videos from your gallery
                </p>
              </motion.button>

              {/* Option 2: Camera Card */}
              <motion.button
                onClick={onCameraClick}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.98 }}
                className={`group flex flex-col items-center text-center p-6 sm:p-10 rounded-[28px] transition-all cursor-pointer ${
                  isGlass
                    ? 'glass-card glass-surface'
                    : `border ${config.cardBg} ${config.cardHoverShadow}`
                }`}
              >
                <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center mb-6 transition-all duration-300 ${config.iconContainerBg} group-hover:scale-105`}>
                  <Camera className={`w-9 h-9 sm:w-11 sm:h-11 ${config.iconColor} transition-transform duration-300 group-hover:scale-110`} />
                </div>
                <h3 className={`text-xl sm:text-2xl font-bold mb-3 ${config.textColor}`}>Camera</h3>
                <p className={`text-xs sm:text-sm leading-relaxed max-w-[200px] ${config.subtitleColor}`}>
                  Open your camera to take a photo and upload it
                </p>
                {cameraError && (
                  <span className="mt-3 bg-red-500/10 text-red-500 text-[10px] font-bold px-2 py-1 rounded-md border border-red-500/20">
                    Not Supported
                  </span>
                )}
              </motion.button>

              {/* Option 3: Files Card */}
              <motion.button
                onClick={onFileClick}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.98 }}
                className={`group flex flex-col items-center text-center p-6 sm:p-10 rounded-[28px] transition-all cursor-pointer ${
                  isGlass
                    ? 'glass-card glass-surface'
                    : `border ${config.cardBg} ${config.cardHoverShadow}`
                }`}
              >
                <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center mb-6 transition-all duration-300 ${config.iconContainerBg} group-hover:scale-105`}>
                  <FileText className={`w-9 h-9 sm:w-11 sm:h-11 ${config.iconColor} transition-transform duration-300 group-hover:scale-110`} />
                </div>
                <h3 className={`text-xl sm:text-2xl font-bold mb-3 ${config.textColor}`}>Files</h3>
                <p className={`text-xs sm:text-sm leading-relaxed max-w-[200px] ${config.subtitleColor}`}>
                  Browse your device to select documents or files
                </p>
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default UploadScreen;
