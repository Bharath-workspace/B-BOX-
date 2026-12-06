import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Download, 
  FileText, 
  Printer, 
  Layers, 
  Sparkles, 
  Check, 
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Palette
} from 'lucide-react';
import { GeneratedDocumentData } from '../types';
import { documentEngine, DOCUMENT_THEMES, DocumentThemeName } from '../services/documentEngine';

interface DocumentPreviewModalProps {
  document?: GeneratedDocumentData | null;
  doc?: GeneratedDocumentData | null;
  isOpen: boolean;
  onClose: () => void;
  theme?: string;
  uiStyle?: 'glass' | 'classic';
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  document,
  doc: docProp,
  isOpen,
  onClose,
  theme = 'light',
  uiStyle = 'glass'
}) => {
  const doc = docProp !== undefined ? docProp : document || null;
  const [activeTab, setActiveTab] = useState<'preview' | 'details' | 'styles'>('preview');
  const [selectedTheme, setSelectedTheme] = useState<DocumentThemeName>('modern-blue');
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  useEffect(() => {
    if (doc && isOpen) {
      if (doc.themeName && (DOCUMENT_THEMES as any)[doc.themeName]) {
        setSelectedTheme(doc.themeName as DocumentThemeName);
      }
      renderPreview(doc);
    }
  }, [doc, isOpen]);

  const renderPreview = async (targetDoc: GeneratedDocumentData, overrideTheme?: DocumentThemeName) => {
    setIsRendering(true);
    try {
      if (targetDoc.docDef) {
        const themeObj = DOCUMENT_THEMES[overrideTheme || selectedTheme] || DOCUMENT_THEMES['modern-blue'];
        const updatedDef = {
          ...targetDoc.docDef,
          theme: themeObj
        };
        const blob = await documentEngine.generatePdfBlob(updatedDef);
        const url = URL.createObjectURL(blob);
        setPdfBlobUrl(url);
      } else if (targetDoc.blobUrl && targetDoc.format === 'pdf') {
        setPdfBlobUrl(targetDoc.blobUrl);
      }
    } catch (e) {
      console.error("Preview render failed:", e);
    } finally {
      setIsRendering(false);
    }
  };

  const handleDownload = async (format: 'pdf' | 'docx') => {
    if (!doc) return;
    try {
      if (doc.docDef) {
        const themeObj = DOCUMENT_THEMES[selectedTheme] || DOCUMENT_THEMES['modern-blue'];
        const updatedDef = { ...doc.docDef, theme: themeObj, format };
        const blob = format === 'pdf' 
          ? await documentEngine.generatePdfBlob(updatedDef)
          : await documentEngine.generateDocxBlob(updatedDef);
        
        const baseName = doc.filename.replace(/\.(pdf|docx)$/i, '');
        documentEngine.downloadDocument(blob, `${baseName}.${format}`);
      } else if (doc.blobUrl) {
        const resp = await fetch(doc.blobUrl);
        const blob = await resp.blob();
        documentEngine.downloadDocument(blob, doc.filename);
      }
    } catch (err) {
      console.error("Download error:", err);
    }
  };

  const handlePrint = () => {
    if (pdfBlobUrl) {
      const iframe = window.document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = pdfBlobUrl;
      window.document.body.appendChild(iframe);
      iframe.onload = () => {
        iframe.contentWindow?.print();
      };
    }
  };

  const handleThemeChange = (tName: DocumentThemeName) => {
    setSelectedTheme(tName);
    if (doc) {
      renderPreview(doc, tName);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && doc && (
        <motion.div
          key="doc-preview-backdrop"
          id="document-preview-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={`fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6 backdrop-blur-md ${isDark ? 'bg-black/75' : 'bg-slate-900/25'}`}
          onClick={onClose}
        >
          <motion.div
            key="doc-preview-container"
            id="document-preview-modal-container"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className={`w-full max-w-5xl h-[88vh] rounded-3xl flex flex-col overflow-hidden border transition-all ${
              isGlass
                ? `glass-panel-elevated ${isDark ? 'text-white' : 'text-slate-900'}`
                : isDark
                  ? 'bg-[#080a0f] border-white/10 text-white shadow-2xl shadow-black/80'
                  : 'bg-white border-slate-200 text-slate-900 shadow-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/70 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2.5 rounded-xl ${
              doc.format === 'pdf' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
            }`}>
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base sm:text-lg truncate max-w-md">
                {doc.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {doc.filename} • {doc.docType ? doc.docType.toUpperCase() : 'DOCUMENT'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Download PDF */}
            <button
              id="modal-download-pdf-btn"
              onClick={() => handleDownload('pdf')}
              className="px-3.5 py-2 bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              title="Download PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            {/* Download DOCX */}
            <button
              id="modal-download-docx-btn"
              onClick={() => handleDownload('docx')}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
              }`}
              title="Download Word (.docx)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>DOCX</span>
            </button>

            <button
              id="modal-print-btn"
              onClick={handlePrint}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : isDark ? 'border-slate-800 hover:bg-slate-800 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
              title="Print Document"
            >
              <Printer className="w-4 h-4" />
            </button>

            <button
              id="modal-close-btn"
              onClick={onClose}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : isDark ? 'border-slate-800 hover:bg-slate-800 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Subheader / Tabs */}
        <div className="flex items-center justify-between px-6 py-2.5 border-b border-slate-200/50 dark:border-white/10 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                activeTab === 'preview'
                  ? isGlass
                    ? 'glass-btn-primary'
                    : (isDark ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-900')
                  : isGlass
                    ? 'glass-btn-grey'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Document Preview
            </button>
            <button
              onClick={() => setActiveTab('styles')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'styles'
                  ? isGlass
                    ? 'glass-btn-primary'
                    : (isDark ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-900')
                  : isGlass
                    ? 'glass-btn-grey'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Theme & Styling</span>
            </button>
            <button
              onClick={() => setActiveTab('details')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                activeTab === 'details'
                  ? isGlass
                    ? 'glass-btn-primary'
                    : (isDark ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-900')
                  : isGlass
                    ? 'glass-btn-grey'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Structure & Metrics
            </button>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Engine: <span className="font-semibold text-blue-500">B-Box Document v2</span>
          </div>
        </div>

        {/* Content Body */}
        <div className={`flex-1 overflow-hidden relative flex ${
          isGlass
            ? isDark ? 'bg-black/45' : 'bg-blue-50/35'
            : isDark ? 'bg-[#06080d]' : 'bg-slate-100'
        }`}>
          {activeTab === 'preview' && (
            <div className="w-full h-full flex items-center justify-center p-4">
              {isRendering ? (
                <div className={`flex flex-col items-center gap-3 p-6 rounded-2xl ${isGlass ? 'glass-surface glass-shimmer' : ''}`}>
                  <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Rendering visual document...</p>
                </div>
              ) : pdfBlobUrl ? (
                <iframe 
                  id="pdf-preview-frame"
                  src={`${pdfBlobUrl}#toolbar=0&navpanes=0`} 
                  className="w-full h-full rounded-2xl shadow-xl border border-slate-300/60 dark:border-white/10 bg-white"
                  title="Document Preview"
                />
              ) : (
                <div className="text-sm text-slate-500 dark:text-slate-400">Preview not available for this file type. Click download above.</div>
              )}
            </div>
          )}

          {activeTab === 'styles' && (
            <div className="w-full h-full p-6 sm:p-8 overflow-y-auto max-w-3xl mx-auto space-y-6">
              <div>
                <h4 className="text-base font-bold mb-1">Color Palette & Typography Theme</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch the design system of your document instantly. Changes apply to both PDF and DOCX outputs.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Object.values(DOCUMENT_THEMES).map((t) => {
                  const isSelected = selectedTheme === t.name;
                  return (
                    <button
                      key={t.name}
                      onClick={() => handleThemeChange(t.name as DocumentThemeName)}
                      className={`p-4 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                        isSelected 
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/25 shadow-sm' 
                          : isGlass
                            ? 'glass-card glass-surface'
                            : (isDark ? 'border-white/10 bg-[#0d0f15] hover:border-white/20' : 'border-slate-200 bg-white hover:border-slate-300')
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex -space-x-1.5">
                          <div className="w-5 h-5 rounded-full border-2 border-white dark:border-slate-900" style={{ backgroundColor: t.primaryColor }} />
                          <div className="w-5 h-5 rounded-full border-2 border-white dark:border-slate-900" style={{ backgroundColor: t.secondaryColor }} />
                          <div className="w-5 h-5 rounded-full border-2 border-white dark:border-slate-900" style={{ backgroundColor: t.accentColor }} />
                        </div>
                        <div>
                          <div className="font-semibold text-sm">{t.displayName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{t.primaryColor}</div>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 flex justify-end">
                <button
                  onClick={() => setActiveTab('preview')}
                  className={`px-6 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                    isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/20'
                  }`}
                >
                  Apply & View Preview
                </button>
              </div>
            </div>
          )}

          {activeTab === 'details' && (
            <div className="w-full h-full p-6 sm:p-8 overflow-y-auto max-w-3xl mx-auto space-y-6">
              <div>
                <h4 className="text-base font-bold mb-1">Document Structure & Quality Verification</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Detailed inspection report from the B-Box Quality Control Engine.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-4 rounded-2xl border ${isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-200'}`}>
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Quality Score</div>
                  <div className="text-2xl font-black text-emerald-500 mt-1">{doc.qualityScore || 100}%</div>
                </div>
                <div className={`p-4 rounded-2xl border ${isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-200'}`}>
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Estimated Pages</div>
                  <div className="text-2xl font-black text-blue-500 mt-1">{doc.pageCount || 1}</div>
                </div>
                <div className={`p-4 rounded-2xl border ${isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-200'}`}>
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Word Count</div>
                  <div className="text-2xl font-black text-purple-500 mt-1">{doc.wordCount || 0}</div>
                </div>
                <div className={`p-4 rounded-2xl border ${isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-200'}`}>
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Doc Type</div>
                  <div className="text-2xl font-black text-slate-700 dark:text-slate-200 mt-1 capitalize">{doc.docType || 'Report'}</div>
                </div>
              </div>

              {doc.validationNotes && doc.validationNotes.length > 0 && (
                <div className={`p-4 rounded-2xl border ${isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-200'}`}>
                  <h5 className="text-xs font-bold mb-2 flex items-center gap-1.5 text-blue-500">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Optimization Log</span>
                  </h5>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                    {doc.validationNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
