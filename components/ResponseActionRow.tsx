import React, { useState, useCallback } from 'react';
import { Copy, Check, Volume2, VolumeX, RotateCcw, BookOpen, FileText, Download, Loader2 } from 'lucide-react';
import { Message } from '../types';
import { documentEngine } from '../services/documentEngine';

interface ResponseActionRowProps {
  msg: Message;
  idx: number;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  activeSpeechId?: string | null;
  onReadAloud?: (msg: Message) => void;
  onRegenerate?: (idx: number) => void;
  onOpenSources?: (msg: Message) => void;
  onDocumentCreated?: (msg: Message) => void;
}

export const ResponseActionRow: React.FC<ResponseActionRowProps> = React.memo(({
  msg,
  idx,
  theme,
  uiStyle = 'glass',
  activeSpeechId,
  onReadAloud,
  onRegenerate,
  onOpenSources,
  onDocumentCreated
}) => {
  const isGlass = uiStyle === 'glass';
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const isSpeaking = activeSpeechId === msg.id;

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      // Graceful fallback
    }
  }, [msg.content]);

  const handleExportPdf = useCallback(async () => {
    if (exportingPdf || !msg.content) return;
    setExportingPdf(true);
    try {
      const docDef = documentEngine.parseMarkdownToDocument(msg.content, 'B-Box Report', 'pdf');
      const blob = await documentEngine.generatePdfBlob(docDef);
      const filename = `${docDef.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35) || 'bbox-document'}.pdf`;
      documentEngine.downloadDocument(blob, filename);
    } catch (err) {
      console.error("Quick export PDF error:", err);
    } finally {
      setExportingPdf(false);
    }
  }, [exportingPdf, msg.content]);

  const handleExportDocx = useCallback(async () => {
    if (exportingDocx || !msg.content) return;
    setExportingDocx(true);
    try {
      const docDef = documentEngine.parseMarkdownToDocument(msg.content, 'B-Box Document', 'docx');
      const blob = await documentEngine.generateDocxBlob(docDef);
      const filename = `${docDef.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35) || 'bbox-document'}.docx`;
      documentEngine.downloadDocument(blob, filename);
    } catch (err) {
      console.error("Quick export DOCX error:", err);
    } finally {
      setExportingDocx(false);
    }
  }, [exportingDocx, msg.content]);

  const handleReadAloud = useCallback(() => {
    if (onReadAloud) {
      onReadAloud(msg);
    } else {
      // Fallback local voice system
      if (isSpeaking) {
        window.speechSynthesis.cancel();
      } else {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(msg.content);
        window.speechSynthesis.speak(utterance);
      }
    }
  }, [onReadAloud, msg, isSpeaking]);

  const handleRegenerate = useCallback(() => {
    if (onRegenerate) {
      onRegenerate(idx);
    }
  }, [onRegenerate, idx]);

  const handleSources = useCallback(() => {
    if (onOpenSources) {
      onOpenSources(msg);
    }
  }, [onOpenSources, msg]);

  const btnBaseClass = `flex items-center gap-2 px-3 py-1.5 border rounded-xl text-[11px] font-bold transition-all active:scale-95 duration-200 cursor-pointer`;
  const lightBtnClass = `bg-white border-slate-200 text-slate-600 shadow-sm hover:border-slate-300 hover:bg-slate-50 hover:text-blue-600`;
  const darkBtnClass = `bg-[#0d0f15] border-white/10 text-slate-300 shadow-sm hover:border-white/20 hover:bg-[#141821] hover:text-white`;

  const btnClass = isGlass
    ? `${btnBaseClass} glass-btn-grey`
    : theme === 'dark' ? `${btnBaseClass} ${darkBtnClass}` : `${btnBaseClass} ${lightBtnClass}`;

  return (
    <div className="flex flex-wrap items-center gap-2 mt-4 select-none">
      {/* Copy Button */}
      <button
        onClick={handleCopy}
        className={btnClass}
        title="Copy response to clipboard"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-emerald-500">Copied</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </>
        )}
      </button>

      {/* Export as PDF */}
      <button
        onClick={handleExportPdf}
        disabled={exportingPdf}
        className={`${btnClass} text-rose-600 dark:text-rose-400 hover:text-rose-700`}
        title="Export this response as a professional PDF"
      >
        {exportingPdf ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
            <span>Exporting PDF...</span>
          </>
        ) : (
          <>
            <FileText className="w-3.5 h-3.5 text-rose-500" />
            <span>Export PDF</span>
          </>
        )}
      </button>

      {/* Export as DOCX */}
      <button
        onClick={handleExportDocx}
        disabled={exportingDocx}
        className={`${btnClass} text-blue-600 dark:text-blue-400 hover:text-blue-700`}
        title="Export this response as Microsoft Word document (.docx)"
      >
        {exportingDocx ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
            <span>Exporting DOCX...</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 text-blue-500" />
            <span>Export DOCX</span>
          </>
        )}
      </button>

      {/* Read Aloud Button */}
      <button
        onClick={handleReadAloud}
        className={`${btnClass} ${isSpeaking ? 'border-amber-500/30 text-amber-500 bg-amber-500/5' : ''}`}
        title={isSpeaking ? "Pause/Stop output" : "Read response aloud"}
      >
        {isSpeaking ? (
          <>
            <VolumeX className="w-3.5 h-3.5 animate-pulse text-amber-500" />
            <span className="text-amber-500">Stop AI Voice</span>
          </>
        ) : (
          <>
            <Volume2 className="w-3.5 h-3.5" />
            <span>Read Aloud</span>
          </>
        )}
      </button>

      {/* Regenerate Button */}
      <button
        onClick={handleRegenerate}
        className={btnClass}
        title="Regenerate this response"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Regenerate</span>
      </button>

      {/* Sources Button */}
      <button
        onClick={handleSources}
        className={btnClass}
        title="View information sources"
      >
        <BookOpen className="w-3.5 h-3.5" />
        <span>Sources</span>
      </button>
    </div>
  );
});
