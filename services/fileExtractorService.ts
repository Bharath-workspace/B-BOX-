import * as XLSX from 'xlsx';
import * as mammoth from 'mammoth';
import JSZip from 'jszip';

export interface ExtractedFile {
  text: string;
  mimeType: string;
  preview: string;
  name: string;
}

/**
 * Strips basic RTF commands to extract plain readable text.
 */
function parseRTF(rtf: string): string {
  // Simple regex to clear RTF control words and groups
  let text = rtf.replace(/\{\*?\\[^{}]*\}/g, '');
  text = text.replace(/\\([a-z]{1,32})(-?\d+)? ?/g, '');
  text = text.replace(/\\'[0-9a-f]{2}/g, '');
  text = text.replace(/[\r\n]/g, ' ');
  text = text.replace(/\{|\}/g, '');
  return text.trim();
}

/**
 * Parses slide XML text elements from PPTX.
 */
async function parsePPTX(arrayBuffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  let slidesText: string[] = [];
  
  // Slide list usually in ppt/slides/
  const slides = Object.keys(zip.files).filter(path => 
    path.startsWith('ppt/slides/slide') && path.endsWith('.xml')
  );
  
  // Sort slides numerically
  slides.sort((a, b) => {
    const numA = parseInt(a.replace(/[^0-9]/g, ''), 10) || 0;
    const numB = parseInt(b.replace(/[^0-9]/g, ''), 10) || 0;
    return numA - numB;
  });

  for (let idx = 0; idx < slides.length; idx++) {
    const slidePath = slides[idx];
    const content = await zip.file(slidePath)?.async('string');
    if (content) {
      // Find all <a:t>...</a:t> text nodes in PowerPoint slide
      const textMatches = content.match(/<a:t>([^<]*)<\/a:t>/g) || [];
      const cleanTexts = textMatches.map(m => m.replace(/<[^>]*>/g, '').trim()).filter(Boolean);
      if (cleanTexts.length > 0) {
        slidesText.push(`--- Slide ${idx + 1} ---\n${cleanTexts.join(' ')}`);
      }
    }
  }

  if (slidesText.length === 0) {
    return 'PPTX structure detected but no slide text content retrieved.';
  }
  return slidesText.join('\n\n');
}

/**
 * Parses ODT content.xml for paragraphs and tables.
 */
async function parseODT(arrayBuffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const contentXml = await zip.file('content.xml')?.async('string');
  if (!contentXml) {
    throw new Error('Invalid ODT: content.xml not found');
  }

  // Basic regex match for text paragraph tags in OpenOffice/LibreOffice XML
  const paragraphMatches = contentXml.match(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g) || [];
  const cleanTexts = paragraphMatches
    .map(p => p.replace(/<[^>]*>/g, '').trim())
    .filter(Boolean);

  return cleanTexts.join('\n\n');
}

/**
 * Processes a uploaded Zip file to summarize archive contents.
 */
async function parseZIP(arrayBuffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  let summary = `ZIP Archive Summary:\n====================\nFiles contained in this archive:\n`;
  
  const fileKeys = Object.keys(zip.files);
  for (const path of fileKeys) {
    const zipEntry = zip.files[path];
    if (zipEntry.dir) {
      summary += `📁 [Directory] ${path}\n`;
    } else {
      const dateStr = zipEntry.date ? zipEntry.date.toISOString().substring(0, 10) : 'unknown';
      const sizeStr = (zipEntry as any)._data?.compressedSize !== undefined ? `${(zipEntry as any)._data.compressedSize} bytes` : 'unknown size';
      summary += `📄 [File] ${path} (${dateStr}, size: ${sizeStr})\n`;
    }
  }

  summary += `\nContents of readable text/code files inside the ZIP:\n==================================================\n`;
  
  // Try to inspect small text-based files in ZIP (max 5 files/up to 20KB each)
  let analyzedCount = 0;
  for (const path of fileKeys) {
    const zipEntry = zip.files[path];
    if (!zipEntry.dir && analyzedCount < 5) {
      const ext = path.split('.').pop()?.toLowerCase() || '';
      const textExtensions = ['txt', 'csv', 'json', 'xml', 'js', 'ts', 'py', 'java', 'c', 'cpp', 'css', 'html', 'sql', 'toml', 'md'];
      
      if (textExtensions.includes(ext)) {
        const textContent = await zipEntry.async('string');
        const truncatedText = textContent.length > 3000 ? textContent.substring(0, 3000) + '\n... [TRUNCATED] ...' : textContent;
        summary += `\n--- Contents of: ${path} ---\n${truncatedText}\n`;
        analyzedCount++;
      }
    }
  }
  
  return summary;
}

/**
 * Service to extract and format contents of various file types on the client side.
 */
export const fileExtractorService = {
  extractText: async (file: File): Promise<ExtractedFile> => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    
    // Default response placeholders
    let text = '';
    let mimeType = 'text/plain';
    let preview = '';

    try {
      // 1. Spreadsheet analysis (.xlsx, .xls)
      if (ext === 'xlsx' || ext === 'xls') {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        let sheetsText: string[] = [];
        
        workbook.SheetNames.forEach(sheetName => {
          const sheet = workbook.Sheets[sheetName];
          const csvData = XLSX.utils.sheet_to_csv(sheet);
          if (csvData.trim()) {
            sheetsText.push(`Sheet: ${sheetName}\n====================\n${csvData}`);
          }
        });
        
        text = sheetsText.join('\n\n');
        mimeType = 'text/csv';
        preview = `Workbook loaded: ${workbook.SheetNames.length} sheets (${workbook.SheetNames.join(', ')}).`;
      } 
      
      // 2. Word document analysis (.docx)
      else if (ext === 'docx') {
        const data = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: data });
        text = result.value || '';
        mimeType = 'text/markdown';
        preview = text.substring(0, 200) + '...';
      } 
      
      // 3. Presentation slides (.pptx)
      else if (ext === 'pptx') {
        const data = await file.arrayBuffer();
        text = await parsePPTX(data);
        mimeType = 'text/markdown';
        preview = text.substring(0, 200) + '...';
      } 
      
      // 4. Archive file (.zip)
      else if (ext === 'zip') {
        const data = await file.arrayBuffer();
        text = await parseZIP(data);
        mimeType = 'text/plain';
        preview = `ZIP file loaded. Parsed contents.`;
      } 
      
      // 5. OpenDocument Rich Text (.odt)
      else if (ext === 'odt') {
        const data = await file.arrayBuffer();
        text = await parseODT(data);
        mimeType = 'text/plain';
        preview = text.substring(0, 200) + '...';
      } 
      
      // 6. Rich Text Format (.rtf)
      else if (ext === 'rtf') {
        const rtfRaw = await file.text();
        text = parseRTF(rtfRaw);
        mimeType = 'text/plain';
        preview = text.substring(0, 200) + '...';
      } 
      
      // 7. Regular text (HTML, Markdown, SQL, JS, TS, JSON, etc.)
      else {
        // Plain text, HTML/JSON/XML and source code preserved verbatim without truncation or rewriting
        text = await file.text();
        
        if (ext === 'csv') {
          mimeType = 'text/csv';
        } else if (ext === 'html' || ext === 'htm') {
          mimeType = 'text/html';
        } else if (ext === 'json') {
          mimeType = 'application/json';
        } else {
          mimeType = 'text/plain';
        }
        
        preview = text.substring(0, 200) + (text.length > 200 ? '...' : '');
      }
    } catch (err: any) {
      console.error(`Error processing file ${file.name}:`, err);
      text = `[B BOX File Extraction Offline Alert]\nFailed to parse binary contents of ${file.name}.\nError details: ${err?.message || err}`;
      mimeType = 'text/plain';
      preview = `Error: could not extract file content.`;
    }

    // Double check we have some content
    if (!text.trim()) {
      text = `[Empty File] The uploaded file ${file.name} contains no readable text content.`;
    }

    return {
      text,
      mimeType,
      preview,
      name: file.name
    };
  },

  extractZipProjectFiles: async (file: File): Promise<{ path: string; name: string; content: string }[]> => {
    const data = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(data);
    const out: { path: string; name: string; content: string }[] = [];
    const textExtensions = new Set([
      'txt', 'csv', 'json', 'xml', 'js', 'jsx', 'mjs', 'ts', 'tsx',
      'py', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'rb',
      'php', 'sql', 'kt', 'swift', 'dart', 'css', 'scss', 'html', 'htm',
      'yaml', 'yml', 'toml', 'md', 'sh', 'svg', 'env'
    ]);

    for (const path of Object.keys(zip.files)) {
      const entry = zip.files[path];
      if (entry.dir || path.includes('node_modules/') || path.startsWith('__MACOSX/')) continue;
      const ext = path.split('.').pop()?.toLowerCase() || '';
      if (!textExtensions.has(ext)) continue;
      const content = await entry.async('string');
      if (content.length <= 500_000) {
        out.push({
          path,
          name: path.split('/').pop() || path,
          content
        });
      }
    }
    return out;
  }
};
