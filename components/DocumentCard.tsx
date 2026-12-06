import React, { useState, useCallback } from 'react';
import { 
  FileText, 
  Download, 
  Eye, 
  RefreshCw, 
  CheckCircle2, 
  FileCode, 
  Layers, 
  Sparkles,
  ExternalLink,
  ChevronRight,
  Printer
} from 'lucide-react';
import { GeneratedDocumentData } from '../types';
import { documentEngine, DOCUMENT_THEMES, DocumentThemeName } from '../services/documentEngine';

interface DocumentCardProps {
  document?: GeneratedDocumentData;
  doc?: GeneratedDocumentData;
  theme?: string;
  uiStyle?: 'glass' | 'classic';
  onOpenPreview?: (doc: GeneratedDocumentData) => void;
  onPreview?: (doc: GeneratedDocumentData) => void;
  onUpdateDocument?: (doc: GeneratedDocumentData) => void;
}

export const DocumentCard: React.FC<DocumentCardProps> = React.memo(({
  document,
  doc: docProp,
  theme = 'light',
  uiStyle = 'glass',
  onOpenPreview,
  onPreview,
  onUpdateDocument
}) => {
  const [isConverting, setIsConverting] = useState(false);
  const doc = docProp || document;
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const isPdf = doc?.format === 'pdf';

  const handlePreview = useCallback(() => {
    if (!doc) return;
    if (onPreview) onPreview(doc);
    else if (onOpenPreview) onOpenPreview(doc);
  }, [doc, onPreview, onOpenPreview]);

  const handleDownload = useCallback(async () => {
    if (!doc) return;
    try {
      if (doc.blobUrl) {
        const response = await fetch(doc.blobUrl);
        const blob = await response.blob();
        documentEngine.downloadDocument(blob, doc.filename);
      } else if (doc.docDef) {
        const blob = isPdf 
          ? await documentEngine.generatePdfBlob(doc.docDef)
          : await documentEngine.generateDocxBlob(doc.docDef);
        documentEngine.downloadDocument(blob, doc.filename);
      }
    } catch (err) {
      console.error("Failed to download document:", err);
    }
  }, [doc, isPdf]);

  const handleFormatConvert = useCallback(async (targetFormat: 'pdf' | 'docx') => {
    if (!doc || !doc.docDef || isConverting) return;
    setIsConverting(true);
    try {
      const updatedDef = {
        ...doc.docDef,
        format: targetFormat
      };

      const newBlob = targetFormat === 'pdf'
        ? await documentEngine.generatePdfBlob(updatedDef)
        : await documentEngine.generateDocxBlob(updatedDef);

      const newBlobUrl = URL.createObjectURL(newBlob);
      const baseName = doc.filename.replace(/\.(pdf|docx)$/i, '');
      const newFilename = `${baseName}.${targetFormat}`;

      const updatedDoc: GeneratedDocumentData = {
        ...doc,
        format: targetFormat,
        filename: newFilename,
        blobUrl: newBlobUrl,
        fileSizeBytes: newBlob.size,
        docDef: updatedDef
      };

      if (onUpdateDocument) {
        onUpdateDocument(updatedDoc);
      }
    } catch (e) {
      console.error("Conversion error:", e);
    } finally {
      setIsConverting(false);
    }
  }, [doc, isConverting, onUpdateDocument]);

  const handleConvertClick = useCallback(() => {
    handleFormatConvert(isPdf ? 'docx' : 'pdf');
  }, [handleFormatConvert, isPdf]);

  if (!doc) return null;

  return (
    <div 
      id={`doc-card-${doc.id}`}
      className={`my-4 p-5 rounded-2xl border transition-all duration-300 glass-enter-smooth ${
        isGlass
          ? 'glass-card glass-surface'
          : isDark 
            ? 'bg-[#080a0f] border-white/10 hover:border-white/20 shadow-xl shadow-black/50' 
            : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-lg shadow-slate-200/50'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-white/10">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
            isPdf 
              ? 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-red-500/20' 
              : 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-blue-500/20'
          }`}>
            <span className="font-mono text-xs font-black tracking-wider uppercase">
              {doc.format}
            </span>
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className={`text-base font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {doc.title}
              </h4>
              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}>
                <CheckCircle2 className="w-3 h-3" />
                {doc.qualityScore ? `${doc.qualityScore}% Validated` : 'Verified'}
              </span>
            </div>

            <p className={`text-xs mt-0.5 flex items-center gap-2 flex-wrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <span className="font-mono">{doc.filename}</span>
              <span>•</span>
              <span>{doc.pageCount ? `${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}` : 'Multi-section'}</span>
              {doc.wordCount && (
                <>
                  <span>•</span>
                  <span>~{doc.wordCount} words</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            id={`btn-preview-doc-${doc.id}`}
            onClick={handlePreview}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : isDark 
                  ? 'bg-[#0d0f15] hover:bg-white/10 text-slate-200 hover:text-white border border-white/10' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900'
            }`}
            title="Preview Document"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>

          <button
            id={`btn-download-doc-${doc.id}`}
            onClick={handleDownload}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 text-white shadow-md transition-all duration-200 cursor-pointer ${
              isPdf
                ? 'bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 shadow-rose-500/25 active:scale-95'
                : isGlass
                  ? 'glass-btn-primary'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20 active:scale-95'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download {doc.format.toUpperCase()}</span>
          </button>
        </div>
      </div>

      {doc.summary && (
        <div className={`mt-3.5 p-3 rounded-xl text-xs leading-relaxed ${
          isGlass
            ? 'glass-surface text-slate-700 dark:text-slate-300'
            : isDark ? 'bg-[#0d0f15] border border-white/10 text-slate-300' : 'bg-slate-50 text-slate-600'
        }`}>
          <span className="font-semibold text-blue-500 mr-1">Summary:</span>
          {doc.summary}
        </div>
      )}

      <div className="mt-3.5 pt-3 border-t border-slate-200/40 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Format Conversion:
          </span>
          <button
            id={`btn-convert-format-${doc.id}`}
            disabled={isConverting}
            onClick={handleConvertClick}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isGlass
                ? 'glass-btn-grey text-blue-600 dark:text-blue-400'
                : isDark 
                  ? 'bg-[#0d0f15] hover:bg-white/10 text-blue-400 border border-white/10' 
                  : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
            }`}
          >
            <RefreshCw className={`w-3 h-3 ${isConverting ? 'animate-spin' : ''}`} />
            <span>Convert to {isPdf ? 'DOCX (Word)' : 'PDF'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Theme: <span className="capitalize font-semibold">{doc.themeName || 'Modern Blue'}</span>
          </span>
        </div>
      </div>
    </div>
  );
});
