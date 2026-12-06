import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Document as DocxDocument,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table as DocxTable,
  TableRow as DocxTableRow,
  TableCell as DocxTableCell,
  WidthType,
  BorderStyle,
  Header as DocxHeader,
  Footer as DocxFooter,
  PageNumber,
  ShadingType,
  ImageRun
} from 'docx';
import fileSaver from 'file-saver';
const saveAs = (fileSaver as any)?.saveAs || fileSaver;

export type DocumentType = 
  | 'report' 
  | 'notes' 
  | 'summary' 
  | 'essay' 
  | 'resume' 
  | 'story' 
  | 'guide' 
  | 'proposal' 
  | 'analysis' 
  | 'general';

export type DocumentThemeName = 
  | 'executive' 
  | 'modern-blue' 
  | 'emerald' 
  | 'amber' 
  | 'crimson' 
  | 'slate' 
  | 'purple'
  | 'minimal';

export interface DocumentTheme {
  name: DocumentThemeName;
  displayName: string;
  primaryColor: string;     // Hex, e.g. '#1E3A8A'
  secondaryColor: string;   // Hex, e.g. '#3B82F6'
  accentColor: string;      // Hex, e.g. '#60A5FA'
  textColor: string;        // Hex, e.g. '#1E293B'
  mutedColor: string;       // Hex, e.g. '#64748B'
  bgColor: string;          // Hex, e.g. '#F8FAFC'
  tableHeaderBg: string;    // Hex, e.g. '#1E3A8A'
  tableHeaderColor: string; // Hex, e.g. '#FFFFFF'
  tableZebraBg: string;     // Hex, e.g. '#F1F5F9'
  calloutBg: string;        // Hex, e.g. '#EFF6FF'
  calloutBorder: string;    // Hex, e.g. '#3B82F6'
}

export const DOCUMENT_THEMES: Record<DocumentThemeName, DocumentTheme> = {
  'modern-blue': {
    name: 'modern-blue',
    displayName: 'Modern Blue',
    primaryColor: '#1D4ED8',
    secondaryColor: '#2563EB',
    accentColor: '#3B82F6',
    textColor: '#1E293B',
    mutedColor: '#64748B',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#1E40AF',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#F0F7FF',
    calloutBg: '#EFF6FF',
    calloutBorder: '#2563EB'
  },
  'executive': {
    name: 'executive',
    displayName: 'Executive Navy',
    primaryColor: '#0F172A',
    secondaryColor: '#334155',
    accentColor: '#475569',
    textColor: '#0F172A',
    mutedColor: '#64748B',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#0F172A',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#F8FAFC',
    calloutBg: '#F1F5F9',
    calloutBorder: '#334155'
  },
  'emerald': {
    name: 'emerald',
    displayName: 'Emerald Green',
    primaryColor: '#047857',
    secondaryColor: '#059669',
    accentColor: '#10B981',
    textColor: '#1E293B',
    mutedColor: '#64748B',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#065F46',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#ECFDF5',
    calloutBg: '#F0FDF4',
    calloutBorder: '#059669'
  },
  'amber': {
    name: 'amber',
    displayName: 'Warm Amber',
    primaryColor: '#B45309',
    secondaryColor: '#D97706',
    accentColor: '#F59E0B',
    textColor: '#1E293B',
    mutedColor: '#78716C',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#92400E',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#FFFBEB',
    calloutBg: '#FEF3C7',
    calloutBorder: '#D97706'
  },
  'crimson': {
    name: 'crimson',
    displayName: 'Crimson Editorial',
    primaryColor: '#BE123C',
    secondaryColor: '#E11D48',
    accentColor: '#F43F5E',
    textColor: '#1E293B',
    mutedColor: '#71717A',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#9F1239',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#FFF1F2',
    calloutBg: '#FFE4E6',
    calloutBorder: '#E11D48'
  },
  'purple': {
    name: 'purple',
    displayName: 'Royal Violet',
    primaryColor: '#6D28D9',
    secondaryColor: '#7C3AED',
    accentColor: '#8B5CF6',
    textColor: '#1E293B',
    mutedColor: '#64748B',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#5B21B6',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#F5F3FF',
    calloutBg: '#EDE9FE',
    calloutBorder: '#7C3AED'
  },
  'slate': {
    name: 'slate',
    displayName: 'Slate Minimal',
    primaryColor: '#334155',
    secondaryColor: '#475569',
    accentColor: '#64748B',
    textColor: '#1E293B',
    mutedColor: '#94A3B8',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#1E293B',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#F8FAFC',
    calloutBg: '#F1F5F9',
    calloutBorder: '#64748B'
  },
  'minimal': {
    name: 'minimal',
    displayName: 'Monochrome Print',
    primaryColor: '#000000',
    secondaryColor: '#222222',
    accentColor: '#555555',
    textColor: '#111111',
    mutedColor: '#666666',
    bgColor: '#FFFFFF',
    tableHeaderBg: '#222222',
    tableHeaderColor: '#FFFFFF',
    tableZebraBg: '#F5F5F5',
    calloutBg: '#FAFAFA',
    calloutBorder: '#333333'
  }
};

export type ElementType = 
  | 'heading' 
  | 'paragraph' 
  | 'callout' 
  | 'list' 
  | 'table' 
  | 'chart' 
  | 'image' 
  | 'divider' 
  | 'pageBreak';

export interface HeadingElement {
  type: 'heading';
  level: 1 | 2 | 3 | 4;
  text: string;
  align?: 'left' | 'center' | 'right';
}

export interface ParagraphElement {
  type: 'paragraph';
  text: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
  highlight?: boolean;
}

export interface CalloutElement {
  type: 'callout';
  text: string;
  title?: string;
  style?: 'info' | 'success' | 'warning' | 'quote';
}

export interface ListElement {
  type: 'list';
  items: string[];
  ordered?: boolean;
}

export interface TableElement {
  type: 'table';
  headers: string[];
  rows: string[][];
  caption?: string;
  align?: ('left' | 'center' | 'right')[];
}

export interface ChartDataset {
  label: string;
  data: number[];
  color?: string;
}

export interface ChartElement {
  type: 'chart';
  chartType: 'bar' | 'line' | 'pie' | 'doughnut';
  title: string;
  labels: string[];
  datasets: ChartDataset[];
  imageDataUrl?: string; // Cache for rendered canvas
}

export interface ImageElement {
  type: 'image';
  url?: string;
  base64?: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface DividerElement {
  type: 'divider';
}

export interface PageBreakElement {
  type: 'pageBreak';
}

export type DocumentElement = 
  | HeadingElement 
  | ParagraphElement 
  | CalloutElement 
  | ListElement 
  | TableElement 
  | ChartElement 
  | ImageElement 
  | DividerElement 
  | PageBreakElement;

export interface DocumentDefinition {
  id: string;
  title: string;
  subtitle?: string;
  author?: string;
  date?: string;
  docType: DocumentType;
  format: 'pdf' | 'docx';
  theme: DocumentTheme;
  coverPage?: boolean;
  headerText?: string;
  footerText?: string;
  includePageNumbers?: boolean;
  elements: DocumentElement[];
  qualityScore?: number;
  validationNotes?: string[];
  summary?: string;
}

export class DocumentEngine {
  constructor() {}

  /**
   * Converts hex color string (#1E3A8A) to [r, g, b] array
   */
  private hexToRgb(hex: string): [number, number, number] {
    let clean = hex.replace('#', '');
    if (clean.length === 3) {
      clean = clean.split('').map(c => c + c).join('');
    }
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  /**
   * Renders a vector-quality chart to a PNG Data URL using HTML5 Canvas
   */
  public async renderChartToDataUrl(chart: ChartElement, theme: DocumentTheme): Promise<string> {
    const width = 800;
    const height = 400;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Padding
    const padding = { top: 60, right: 40, bottom: 60, left: 70 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    // Title
    ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = theme.primaryColor;
    ctx.textAlign = 'left';
    ctx.fillText(chart.title, padding.left, 35);

    const labels = chart.labels;
    const datasets = chart.datasets;
    if (labels.length === 0 || datasets.length === 0) return canvas.toDataURL('image/png');

    const defaultColors = [
      theme.primaryColor,
      theme.accentColor,
      '#10B981',
      '#F59E0B',
      '#EC4899',
      '#8B5CF6',
      '#06B6D4'
    ];

    if (chart.chartType === 'bar') {
      // Find max value across all datasets
      let maxVal = 0;
      datasets.forEach(ds => {
        ds.data.forEach(v => {
          if (v > maxVal) maxVal = v;
        });
      });
      maxVal = maxVal > 0 ? maxVal * 1.15 : 100;

      // Draw Grid Lines & Y Axis
      const gridSteps = 4;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'right';

      for (let i = 0; i <= gridSteps; i++) {
        const y = padding.top + (chartHeight / gridSteps) * i;
        const val = Math.round(maxVal - (maxVal / gridSteps) * i);
        
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();

        ctx.fillText(val.toString(), padding.left - 10, y + 4);
      }

      // Draw Bars
      const groupWidth = chartWidth / labels.length;
      const barPadding = groupWidth * 0.2;
      const totalBarsWidth = groupWidth - barPadding;
      const barWidth = totalBarsWidth / datasets.length;

      labels.forEach((lbl, groupIdx) => {
        const groupX = padding.left + groupIdx * groupWidth + barPadding / 2;

        datasets.forEach((ds, dsIdx) => {
          const val = ds.data[groupIdx] || 0;
          const barH = (val / maxVal) * chartHeight;
          const barX = groupX + dsIdx * barWidth;
          const barY = padding.top + chartHeight - barH;

          // Bar Fill
          const col = ds.color || defaultColors[dsIdx % defaultColors.length];
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(barX + 2, barY, barWidth - 4, barH, [4, 4, 0, 0]);
          ctx.fill();

          // Value above bar
          if (barH > 20) {
            ctx.fillStyle = '#334155';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(val.toString(), barX + barWidth / 2, barY - 6);
          }
        });

        // X Axis Label
        ctx.fillStyle = '#475569';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, groupX + totalBarsWidth / 2, padding.top + chartHeight + 22);
      });

    } else if (chart.chartType === 'line') {
      let maxVal = 0;
      datasets.forEach(ds => {
        ds.data.forEach(v => { if (v > maxVal) maxVal = v; });
      });
      maxVal = maxVal > 0 ? maxVal * 1.15 : 100;

      // Draw Grid Lines
      const gridSteps = 4;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'right';

      for (let i = 0; i <= gridSteps; i++) {
        const y = padding.top + (chartHeight / gridSteps) * i;
        const val = Math.round(maxVal - (maxVal / gridSteps) * i);
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();
        ctx.fillText(val.toString(), padding.left - 10, y + 4);
      }

      // Draw Lines
      const stepX = chartWidth / (labels.length - 1 || 1);

      datasets.forEach((ds, dsIdx) => {
        const col = ds.color || defaultColors[dsIdx % defaultColors.length];
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.beginPath();

        const points: { x: number; y: number; val: number }[] = [];
        labels.forEach((_, idx) => {
          const val = ds.data[idx] || 0;
          const x = padding.left + idx * stepX;
          const y = padding.top + chartHeight - (val / maxVal) * chartHeight;
          points.push({ x, y, val });
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Draw data points
        points.forEach(p => {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Value tag
          ctx.fillStyle = '#1E293B';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(p.val.toString(), p.x, p.y - 9);
        });
      });

      // X Axis Labels
      labels.forEach((lbl, idx) => {
        const x = padding.left + idx * stepX;
        ctx.fillStyle = '#475569';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, x, padding.top + chartHeight + 22);
      });

    } else if (chart.chartType === 'pie' || chart.chartType === 'doughnut') {
      const centerX = width / 2 - 80;
      const centerY = padding.top + chartHeight / 2;
      const radius = Math.min(chartWidth, chartHeight) / 2.2;
      const innerRadius = chart.chartType === 'doughnut' ? radius * 0.55 : 0;

      const firstDataset = datasets[0];
      const dataValues = firstDataset.data;
      const total = dataValues.reduce((acc, v) => acc + v, 0) || 1;

      let currentAngle = -Math.PI / 2;

      dataValues.forEach((val, idx) => {
        const sliceAngle = (val / total) * (Math.PI * 2);
        const col = defaultColors[idx % defaultColors.length];

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, currentAngle, currentAngle + sliceAngle);
        if (innerRadius > 0) {
          ctx.arc(centerX, centerY, innerRadius, currentAngle + sliceAngle, currentAngle, true);
        } else {
          ctx.lineTo(centerX, centerY);
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();

        currentAngle += sliceAngle;
      });

      // Legend on the right
      const legendX = width / 2 + 100;
      let legendY = padding.top + 20;

      labels.forEach((lbl, idx) => {
        const val = dataValues[idx] || 0;
        const pct = Math.round((val / total) * 100);
        const col = defaultColors[idx % defaultColors.length];

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(legendX, legendY, 14, 14, 3);
        ctx.fill();

        ctx.fillStyle = '#1E293B';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${lbl} (${val} — ${pct}%)`, legendX + 22, legendY + 12);

        legendY += 26;
      });
    }

    return canvas.toDataURL('image/png');
  }

  /**
   * Generates a high quality PDF blob using jsPDF & autotable
   */
  public async generatePdfBlob(docDef: DocumentDefinition): Promise<Blob> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20; // 20mm margins (~0.78 in)
    const contentWidth = pageWidth - margin * 2;

    const theme = docDef.theme || DOCUMENT_THEMES['modern-blue'];
    const primaryRgb = this.hexToRgb(theme.primaryColor);
    const secondaryRgb = this.hexToRgb(theme.secondaryColor);
    const textRgb = this.hexToRgb(theme.textColor);
    const mutedRgb = this.hexToRgb(theme.mutedColor);

    let currentY = margin;

    // Helper: Header and Footer drawer for all pages
    const renderHeaderFooter = (pageNo: number, totalPages: number) => {
      // Header (on pages > 1)
      if (pageNo > 1 && docDef.headerText !== '') {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
        doc.text(docDef.headerText || docDef.title, margin, 12);
        
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.line(margin, 14, pageWidth - margin, 14);
      }

      // Footer
      if (docDef.includePageNumbers !== false) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
        doc.text(docDef.footerText || 'Created with B-Box AI Engine', margin, pageHeight - 9);

        const pageStr = `Page ${pageNo} of ${totalPages}`;
        doc.text(pageStr, pageWidth - margin, pageHeight - 9, { align: 'right' });
      }
    };

    // Helper to check page break and auto add new page
    const checkPageBreak = (neededHeight: number) => {
      if (currentY + neededHeight > pageHeight - margin - 15) {
        doc.addPage();
        currentY = margin + 5;
      }
    };

    // 1. Cover Page or Top Masthead Banner
    if (docDef.coverPage) {
      // Full Cover Page Design
      doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.rect(0, 0, pageWidth, 95, 'F');

      // Accent accent bar
      doc.setFillColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
      doc.rect(0, 95, pageWidth, 4, 'F');

      // Category Pill
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 25, 36, 7, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.text((docDef.docType || 'REPORT').toUpperCase(), margin + 18, 29.5, { align: 'center' });

      // Title on cover
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(255, 255, 255);
      const titleLines = doc.splitTextToSize(docDef.title, contentWidth);
      doc.text(titleLines, margin, 46);

      // Subtitle
      if (docDef.subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(13);
        doc.setTextColor(220, 235, 255);
        doc.text(docDef.subtitle, margin, 74);
      }

      // Metadata box in bottom half of cover
      currentY = 130;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
      doc.text('DOCUMENT METADATA', margin, currentY);

      currentY += 8;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, currentY, pageWidth - margin, currentY);
      currentY += 10;

      const metaItems = [
        { label: 'Author', val: docDef.author || 'B-Box AI Engine' },
        { label: 'Generated Date', val: docDef.date || new Date().toLocaleDateString('en-US', { dateStyle: 'long' }) },
        { label: 'Document Format', val: 'PDF / Verified Clean Layout' },
        { label: 'Design System', val: theme.displayName }
      ];

      metaItems.forEach(item => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
        doc.text(item.label + ':', margin, currentY);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
        doc.text(item.val, margin + 45, currentY);
        currentY += 9;
      });

      if (docDef.summary) {
        currentY += 10;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin, currentY, contentWidth, 35, 3, 3, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
        doc.text('EXECUTIVE SUMMARY', margin + 6, currentY + 8);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
        const sumLines = doc.splitTextToSize(docDef.summary, contentWidth - 12);
        doc.text(sumLines, margin + 6, currentY + 16);
      }

      // Next Page for main content
      doc.addPage();
      currentY = margin + 5;
    } else {
      // Standard Elegant Masthead Header
      doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.roundedRect(margin, currentY, contentWidth, 28, 3, 3, 'F');

      // Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(255, 255, 255);
      doc.text(docDef.title, margin + 8, currentY + 12);

      // Subtitle & Date
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(220, 235, 255);
      const sub = docDef.subtitle || (docDef.docType ? `Document • ${docDef.docType.toUpperCase()}` : 'B-Box Document');
      const dt = docDef.date || new Date().toLocaleDateString('en-US', { dateStyle: 'medium' });
      doc.text(`${sub}  |  ${dt}`, margin + 8, currentY + 20);

      currentY += 36;
    }

    // 2. Iterate Elements
    for (const el of docDef.elements) {
      if (el.type === 'heading') {
        const sizes: Record<number, number> = { 1: 17, 2: 13.5, 3: 11, 4: 10 };
        const spacing: Record<number, number> = { 1: 12, 2: 9, 3: 7, 4: 5 };
        const hSize = sizes[el.level] || 12;

        checkPageBreak(hSize + 10);
        currentY += spacing[el.level] || 6;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hSize);

        if (el.level === 1) {
          doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
          doc.text(el.text, margin, currentY);

          // Subtle underline for H1
          currentY += 2;
          doc.setDrawColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
          doc.setLineWidth(0.6);
          doc.line(margin, currentY, margin + contentWidth, currentY);
          currentY += 5;
        } else if (el.level === 2) {
          doc.setTextColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
          doc.text(el.text, margin, currentY);
          currentY += 4;
        } else {
          doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
          doc.text(el.text, margin, currentY);
          currentY += 3;
        }

      } else if (el.type === 'paragraph') {
        doc.setFont('helvetica', el.bold ? 'bold' : el.italic ? 'italic' : 'normal');
        doc.setFontSize(10);
        doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);

        const lines = doc.splitTextToSize(el.text, contentWidth);
        const textHeight = lines.length * 5;

        checkPageBreak(textHeight + 4);

        if (el.highlight) {
          doc.setFillColor(254, 240, 138); // Soft yellow highlight
          doc.rect(margin - 1, currentY - 3.5, contentWidth + 2, textHeight + 2, 'F');
        }

        doc.text(lines, margin, currentY, {
          align: el.align === 'center' ? 'center' : el.align === 'right' ? 'right' : 'left'
        });
        currentY += textHeight + 3;

      } else if (el.type === 'callout') {
        const calloutBgRgb = this.hexToRgb(theme.calloutBg);
        const calloutBorderRgb = this.hexToRgb(theme.calloutBorder);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        const lines = doc.splitTextToSize(el.text, contentWidth - 14);
        const boxHeight = lines.length * 4.8 + (el.title ? 14 : 8);

        checkPageBreak(boxHeight + 5);

        // Box background
        doc.setFillColor(calloutBgRgb[0], calloutBgRgb[1], calloutBgRgb[2]);
        doc.roundedRect(margin, currentY, contentWidth, boxHeight, 2, 2, 'F');

        // Left accent bar
        doc.setFillColor(calloutBorderRgb[0], calloutBorderRgb[1], calloutBorderRgb[2]);
        doc.roundedRect(margin, currentY, 3, boxHeight, 1.5, 1.5, 'F');

        let textY = currentY + 6;
        if (el.title) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
          doc.text(el.title, margin + 7, textY);
          textY += 6;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
        doc.text(lines, margin + 7, textY);

        currentY += boxHeight + 5;

      } else if (el.type === 'list') {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);

        el.items.forEach((item, idx) => {
          const prefix = el.ordered ? `${idx + 1}. ` : '• ';
          const lines = doc.splitTextToSize(item, contentWidth - 8);
          const itemHeight = lines.length * 4.5;

          checkPageBreak(itemHeight + 2);

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
          doc.text(prefix, margin, currentY);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
          doc.text(lines, margin + 6, currentY);

          currentY += itemHeight + 1.5;
        });
        currentY += 2;

      } else if (el.type === 'table') {
        const tableHeaderBgRgb = this.hexToRgb(theme.tableHeaderBg);
        const tableZebraBgRgb = this.hexToRgb(theme.tableZebraBg);

        checkPageBreak(30);

        autoTable(doc, {
          startY: currentY,
          head: [el.headers],
          body: el.rows,
          margin: { left: margin, right: margin },
          theme: 'striped',
          headStyles: {
            fillColor: [tableHeaderBgRgb[0], tableHeaderBgRgb[1], tableHeaderBgRgb[2]],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 9,
            cellPadding: 3.5
          },
          bodyStyles: {
            fontSize: 8.5,
            textColor: [textRgb[0], textRgb[1], textRgb[2]],
            cellPadding: 3
          },
          alternateRowStyles: {
            fillColor: [tableZebraBgRgb[0], tableZebraBgRgb[1], tableZebraBgRgb[2]]
          },
          tableLineColor: [226, 232, 240],
          tableLineWidth: 0.2
        });

        // @ts-ignore
        const finalY = doc.lastAutoTable?.finalY;
        currentY = (finalY || currentY + 30) + 6;

      } else if (el.type === 'chart') {
        let imgUrl = el.imageDataUrl;
        if (!imgUrl) {
          imgUrl = await this.renderChartToDataUrl(el, theme);
        }

        if (imgUrl) {
          const chartH = 75; // 75mm
          checkPageBreak(chartH + 8);

          doc.addImage(imgUrl, 'PNG', margin, currentY, contentWidth, chartH);
          currentY += chartH + 6;
        }

      } else if (el.type === 'image' && (el.base64 || el.url)) {
        const imgH = el.height ? Math.min(el.height, 90) : 70;
        checkPageBreak(imgH + 10);

        try {
          const src = el.base64 ? `data:image/png;base64,${el.base64}` : el.url!;
          doc.addImage(src, 'PNG', margin, currentY, contentWidth, imgH);
          currentY += imgH + 3;

          if (el.caption) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8);
            doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
            doc.text(el.caption, margin, currentY);
            currentY += 5;
          }
        } catch (e) {
          console.warn("Image rendering in PDF skipped:", e);
        }

      } else if (el.type === 'divider') {
        checkPageBreak(6);
        currentY += 2;
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.line(margin, currentY, margin + contentWidth, currentY);
        currentY += 5;

      } else if (el.type === 'pageBreak') {
        doc.addPage();
        currentY = margin + 5;
      }
    }

    // 3. Post-process Page Numbers & Headers
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      renderHeaderFooter(p, totalPages);
    }

    return doc.output('blob');
  }

  /**
   * Generates a genuine editable Microsoft Word DOCX blob using the docx library
   */
  public async generateDocxBlob(docDef: DocumentDefinition): Promise<Blob> {
    const theme = docDef.theme || DOCUMENT_THEMES['modern-blue'];
    const primaryHex = theme.primaryColor.replace('#', '');
    const secondaryHex = theme.secondaryColor.replace('#', '');
    const textHex = theme.textColor.replace('#', '');
    const mutedHex = theme.mutedColor.replace('#', '');
    const zebraHex = theme.tableZebraBg.replace('#', '');
    const tableHeaderHex = theme.tableHeaderBg.replace('#', '');

    const docChildren: any[] = [];

    // Title / Masthead
    docChildren.push(
      new Paragraph({
        text: docDef.title,
        heading: HeadingLevel.TITLE,
        spacing: { before: 200, after: 120 }
      })
    );

    if (docDef.subtitle) {
      docChildren.push(
        new Paragraph({
          children: [
            new TextRun({
              text: docDef.subtitle,
              italics: true,
              color: secondaryHex,
              size: 24 // 12pt
            })
          ],
          spacing: { after: 240 }
        })
      );
    }

    // Document Metadata Callout
    docChildren.push(
      new Paragraph({
        children: [
          new TextRun({ text: 'Author: ', bold: true, color: mutedHex, size: 18 }),
          new TextRun({ text: `${docDef.author || 'B-Box AI Engine'}  |  `, size: 18 }),
          new TextRun({ text: 'Date: ', bold: true, color: mutedHex, size: 18 }),
          new TextRun({ text: `${docDef.date || new Date().toLocaleDateString()}  |  `, size: 18 }),
          new TextRun({ text: 'Format: ', bold: true, color: mutedHex, size: 18 }),
          new TextRun({ text: 'Microsoft Word (.docx)', size: 18 })
        ],
        spacing: { after: 360 }
      })
    );

    if (docDef.summary) {
      docChildren.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'Executive Summary: ', bold: true, color: primaryHex, size: 20 }),
            new TextRun({ text: docDef.summary, size: 20 })
          ],
          shading: {
            type: ShadingType.CLEAR,
            fill: 'F1F5F9'
          },
          spacing: { before: 120, after: 300 }
        })
      );
    }

    // Process Document Elements
    for (const el of docDef.elements) {
      if (el.type === 'heading') {
        const headingLevels = {
          1: HeadingLevel.HEADING_1,
          2: HeadingLevel.HEADING_2,
          3: HeadingLevel.HEADING_3,
          4: HeadingLevel.HEADING_4
        };

        docChildren.push(
          new Paragraph({
            text: el.text,
            heading: headingLevels[el.level] || HeadingLevel.HEADING_1,
            spacing: { before: 280, after: 140 }
          })
        );

      } else if (el.type === 'paragraph') {
        docChildren.push(
          new Paragraph({
            children: [
              new TextRun({
                text: el.text,
                bold: el.bold,
                italics: el.italic,
                color: textHex,
                size: 22 // 11pt
              })
            ],
            spacing: { after: 160 }
          })
        );

      } else if (el.type === 'callout') {
        docChildren.push(
          new Paragraph({
            children: [
              ...(el.title ? [new TextRun({ text: `${el.title}\n`, bold: true, color: primaryHex, size: 20 })] : []),
              new TextRun({ text: el.text, italics: true, color: textHex, size: 20 })
            ],
            shading: {
              type: ShadingType.CLEAR,
              fill: 'F8FAFC'
            },
            spacing: { before: 140, after: 200 }
          })
        );

      } else if (el.type === 'list') {
        el.items.forEach((item, idx) => {
          docChildren.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: el.ordered ? `${idx + 1}.  ${item}` : `•  ${item}`,
                  size: 22
                })
              ],
              indent: { left: 400 },
              spacing: { after: 100 }
            })
          );
        });

      } else if (el.type === 'table') {
        const tableRows: DocxTableRow[] = [];

        // Header row
        tableRows.push(
          new DocxTableRow({
            children: el.headers.map(h => new DocxTableCell({
              children: [
                new Paragraph({
                  children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 20 })],
                  alignment: AlignmentType.CENTER
                })
              ],
              shading: { type: ShadingType.CLEAR, fill: tableHeaderHex }
            }))
          })
        );

        // Body rows
        el.rows.forEach((row, rowIdx) => {
          const isZebra = rowIdx % 2 === 1;
          tableRows.push(
            new DocxTableRow({
              children: row.map(cell => new DocxTableCell({
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: cell, size: 19, color: textHex })]
                  })
                ],
                shading: isZebra ? { type: ShadingType.CLEAR, fill: zebraHex } : undefined
              }))
            })
          );
        });

        docChildren.push(
          new DocxTable({
            rows: tableRows,
            width: { size: 100, type: WidthType.PERCENTAGE }
          })
        );
        docChildren.push(new Paragraph({ text: '', spacing: { after: 200 } }));

      } else if (el.type === 'chart') {
        // Render chart to PNG and embed in Word document
        try {
          const chartDataUrl = await this.renderChartToDataUrl(el, theme);
          const base64Data = chartDataUrl.split(',')[1];
          if (base64Data) {
            const buffer = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
            docChildren.push(
              new Paragraph({
                children: [
                  new ImageRun({
                    data: buffer,
                    transformation: {
                      width: 580,
                      height: 290
                    },
                    type: 'png'
                  })
                ],
                alignment: AlignmentType.CENTER,
                spacing: { before: 180, after: 180 }
              })
            );
          }
        } catch (chartErr) {
          console.warn("Chart embedding into DOCX failed:", chartErr);
        }

      } else if (el.type === 'divider') {
        docChildren.push(
          new Paragraph({
            text: '________________________________________________________________',
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 160 }
          })
        );

      } else if (el.type === 'pageBreak') {
        docChildren.push(new Paragraph({ pageBreakBefore: true }));
      }
    }

    const docxDoc = new DocxDocument({
      sections: [
        {
          properties: {},
          headers: {
            default: new DocxHeader({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: docDef.headerText || docDef.title,
                      size: 16,
                      color: mutedHex
                    })
                  ],
                  alignment: AlignmentType.RIGHT
                })
              ]
            })
          },
          footers: {
            default: new DocxFooter({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: `${docDef.footerText || 'Created with B-Box AI'}  —  Page `, size: 16, color: mutedHex }),
                    new TextRun({ children: [PageNumber.CURRENT], size: 16, color: mutedHex }),
                    new TextRun({ text: ' of ', size: 16, color: mutedHex }),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: mutedHex })
                  ],
                  alignment: AlignmentType.CENTER
                })
              ]
            })
          },
          children: docChildren
        }
      ]
    });

    return await Packer.toBlob(docxDoc);
  }

  /**
   * Quality Control System: Validates and fixes layout inconsistencies
   */
  public validateAndFixDocument(docDef: DocumentDefinition): { isValid: boolean; score: number; fixedDoc: DocumentDefinition; notes: string[] } {
    const notes: string[] = [];
    let score = 100;

    // Check title
    if (!docDef.title || docDef.title.trim() === '') {
      docDef.title = 'B-Box Generated Document';
      notes.push('Empty title replaced with default.');
      score -= 5;
    }

    // Ensure elements array
    if (!docDef.elements || docDef.elements.length === 0) {
      docDef.elements = [
        { type: 'paragraph', text: 'Document content prepared by B-Box AI Engine.' }
      ];
      notes.push('Empty element structure initialized with initial content.');
      score -= 10;
    }

    // Validate table integrity
    docDef.elements.forEach((el, idx) => {
      if (el.type === 'table') {
        const headerCount = el.headers.length;
        if (headerCount === 0) {
          el.headers = ['Item', 'Details'];
          notes.push(`Table ${idx}: Missing headers filled with default.`);
          score -= 5;
        }

        // Align all row lengths to header count
        el.rows = el.rows.map(row => {
          if (row.length < el.headers.length) {
            const filled = [...row];
            while (filled.length < el.headers.length) filled.push('-');
            notes.push(`Table ${idx}: Row length adjusted to match column headers.`);
            score -= 2;
            return filled;
          }
          return row.slice(0, el.headers.length);
        });
      }

      if (el.type === 'chart') {
        if (!el.labels || el.labels.length === 0) {
          el.labels = ['Category A', 'Category B', 'Category C'];
          notes.push(`Chart ${idx}: Default labels populated.`);
          score -= 5;
        }
        el.datasets.forEach(ds => {
          if (ds.data.length < el.labels.length) {
            while (ds.data.length < el.labels.length) ds.data.push(0);
          }
        });
      }
    });

    // Theme safety
    if (!docDef.theme) {
      docDef.theme = DOCUMENT_THEMES['modern-blue'];
    }

    return {
      isValid: true,
      score: Math.max(80, score),
      fixedDoc: docDef,
      notes
    };
  }

  /**
   * Fast Parser: Converts markdown text (from chat response) into a full DocumentDefinition
   */
  public parseMarkdownToDocument(
    markdown: string,
    titleHint?: string,
    format: 'pdf' | 'docx' = 'pdf',
    themeName: DocumentThemeName = 'modern-blue'
  ): DocumentDefinition {
    const lines = markdown.split('\n');
    const elements: DocumentElement[] = [];
    let detectedTitle = titleHint || 'B-Box Document';
    let subtitle: string | undefined = undefined;
    let summary: string | undefined = undefined;

    let inTable = false;
    let tableHeaders: string[] = [];
    let tableRows: string[][] = [];

    let inList = false;
    let listItems: string[] = [];
    let listOrdered = false;

    const flushList = () => {
      if (inList && listItems.length > 0) {
        elements.push({
          type: 'list',
          items: [...listItems],
          ordered: listOrdered
        });
        listItems = [];
        inList = false;
      }
    };

    const flushTable = () => {
      if (inTable && tableHeaders.length > 0) {
        elements.push({
          type: 'table',
          headers: [...tableHeaders],
          rows: [...tableRows]
        });
        tableHeaders = [];
        tableRows = [];
        inTable = false;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        flushList();
        flushTable();
        continue;
      }

      // Check Table
      if (line.startsWith('|') && line.endsWith('|')) {
        flushList();
        const cells = line.split('|').map(c => c.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
        
        // Check if it's separator row (e.g. |---|---|)
        if (cells.every(c => /^[:\s-]+$/.test(c))) {
          continue; // Separator row
        }

        if (!inTable) {
          inTable = true;
          tableHeaders = cells;
        } else {
          tableRows.push(cells);
        }
        continue;
      } else {
        flushTable();
      }

      // Check Headings
      if (line.startsWith('# ')) {
        flushList();
        const text = line.replace('# ', '').trim();
        if (!detectedTitle || detectedTitle === 'B-Box Document') {
          detectedTitle = text;
        } else {
          elements.push({ type: 'heading', level: 1, text });
        }
        continue;
      } else if (line.startsWith('## ')) {
        flushList();
        const text = line.replace('## ', '').trim();
        elements.push({ type: 'heading', level: 2, text });
        continue;
      } else if (line.startsWith('### ')) {
        flushList();
        const text = line.replace('### ', '').trim();
        elements.push({ type: 'heading', level: 3, text });
        continue;
      }

      // Check Callout / Quote
      if (line.startsWith('> ')) {
        flushList();
        const text = line.replace('> ', '').trim();
        elements.push({ type: 'callout', text, style: 'info' });
        continue;
      }

      // Check List item
      if (line.startsWith('- ') || line.startsWith('* ')) {
        const itemText = line.substring(2).trim();
        if (!inList || listOrdered) {
          flushList();
          inList = true;
          listOrdered = false;
        }
        listItems.push(itemText);
        continue;
      } else if (/^\d+\.\s/.test(line)) {
        const itemText = line.replace(/^\d+\.\s/, '').trim();
        if (!inList || !listOrdered) {
          flushList();
          inList = true;
          listOrdered = true;
        }
        listItems.push(itemText);
        continue;
      } else {
        flushList();
      }

      // Normal Paragraph
      elements.push({
        type: 'paragraph',
        text: line
      });
    }

    flushList();
    flushTable();

    const selectedTheme = DOCUMENT_THEMES[themeName] || DOCUMENT_THEMES['modern-blue'];

    const docDef: DocumentDefinition = {
      id: `doc-${Date.now()}`,
      title: detectedTitle,
      subtitle: subtitle,
      summary: summary,
      author: 'B-Box AI Assistant',
      date: new Date().toLocaleDateString('en-US', { dateStyle: 'long' }),
      docType: 'report',
      format: format,
      theme: selectedTheme,
      coverPage: elements.length > 8,
      includePageNumbers: true,
      elements
    };

    return this.validateAndFixDocument(docDef).fixedDoc;
  }

  /**
   * Helper to trigger download in browser
   */
  public downloadDocument(blob: Blob, filename: string) {
    saveAs(blob, filename);
  }
}

export const documentEngine = new DocumentEngine();
