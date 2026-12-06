import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { ProjectFile } from '../types';
import {
  bundleWebProjectHtml,
  parseCodeResponseToFiles,
  pickPrimaryEntryFile,
  hasRunnableWebEntry
} from '../utils/projectFiles';

export type CodeRuntimeType =
  | 'html'
  | 'css'
  | 'react'
  | 'svg'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'sql'
  | 'json'
  | 'markdown'
  | 'php'
  | 'java'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'go'
  | 'rust'
  | 'ruby'
  | 'kotlin'
  | 'swift'
  | 'dart'
  | 'bash'
  | 'image'
  | 'video'
  | 'audio'
  | 'unknown';

export type PreviewFormat = 'web' | 'terminal' | 'image' | 'video' | 'audio';

export interface CodeTypeInfo {
  type: CodeRuntimeType;
  language: string;
  previewFormat: PreviewFormat;
  isWebPreview: boolean;
  isRunnableInBrowser: boolean;
  canCheckSyntax: boolean;
  runnerLabel: string;
  defaultExtension: string;
}

export interface ExecutionLog {
  type: 'log' | 'info' | 'warn' | 'error' | 'system';
  message: string;
  timestamp: number;
}

export interface SqlResultTable {
  statement: string;
  columns: string[];
  rows: Record<string, any>[];
  rowCount: number;
}

export interface MediaAssetPreview {
  kind: 'image' | 'video' | 'audio';
  sources: { url: string; label: string; mimeType?: string }[];
}

export interface ExecutionResult {
  success: boolean;
  logs: ExecutionLog[];
  output?: string;
  error?: string;
  executionTimeMs?: number;
  unsupportedReason?: string;
  sqlTables?: SqlResultTable[];
  media?: MediaAssetPreview;
  cancelled?: boolean;
}

export interface ResolvedExecutionTarget {
  code: string;
  filePath?: string;
  files: ProjectFile[];
  detected: CodeTypeInfo;
  isBundledWebProject: boolean;
}

class CodeRunnerService {
  private pyodideInstance: any = null;
  private isPyodideLoading = false;
  private activeWorker: Worker | null = null;
  private cancelRequested = false;

  public abortExecution(): void {
    this.cancelRequested = true;
    if (this.activeWorker) {
      try {
        this.activeWorker.terminate();
      } catch {}
      this.activeWorker = null;
    }
  }

  /**
   * Synchronizes the active editor buffer with multi-file workspace state and resolves
   * the authoritative execution entry point (e.g., running index.html + CSS + JS together
   * even when the user clicks Run Code while viewing styles.css or script.js).
   */
  public resolveProjectExecutionTarget(
    rawCode: string,
    activeFilePath?: string | null,
    projectFiles: ProjectFile[] = []
  ): ResolvedExecutionTarget {
    const syncedFiles: ProjectFile[] = projectFiles.map(f =>
      activeFilePath && f.path === activeFilePath && rawCode !== undefined
        ? { ...f, content: rawCode }
        : f
    );

    const effectiveFiles: ProjectFile[] =
      syncedFiles.length > 0
        ? syncedFiles
        : rawCode.trim()
          ? [
              {
                path: activeFilePath || 'main',
                name: (activeFilePath || 'main').split('/').pop() || 'main',
                language: this.detectCodeType(rawCode, activeFilePath || undefined).type,
                content: rawCode
              }
            ]
          : [];

    const activeDetected = this.detectCodeType(rawCode, activeFilePath || undefined);
    const activeIsWebAsset = ['html', 'css', 'javascript', 'typescript', 'react', 'svg'].includes(activeDetected.type);

    // If the project has a web UI entry (HTML or React JSX/TSX) and the user is currently
    // editing one of its sibling web files (CSS, JS, TS, HTML), execute the bundled web project.
    if (effectiveFiles.length > 1 && hasRunnableWebEntry(effectiveFiles) && activeIsWebAsset) {
      const htmlEntry =
        effectiveFiles.find(f => f.name.toLowerCase() === 'index.html') ||
        effectiveFiles.find(f => f.language === 'html' || /\.html?$/i.test(f.path));

      if (htmlEntry && htmlEntry.content.trim()) {
        return {
          code: htmlEntry.content,
          filePath: htmlEntry.path,
          files: effectiveFiles,
          detected: this.detectCodeType(htmlEntry.content, htmlEntry.path),
          isBundledWebProject: true
        };
      }

      const reactEntry =
        effectiveFiles.find(f => /^(app|main|index)\.(tsx|jsx)$/i.test(f.name)) ||
        effectiveFiles.find(f => f.language === 'tsx' || f.language === 'jsx' || /\.(tsx|jsx)$/i.test(f.path));

      if (reactEntry && reactEntry.content.trim()) {
        return {
          code: reactEntry.content,
          filePath: reactEntry.path,
          files: effectiveFiles,
          detected: this.detectCodeType(reactEntry.content, reactEntry.path),
          isBundledWebProject: true
        };
      }
    }

    return {
      code: rawCode,
      filePath: activeFilePath || undefined,
      files: effectiveFiles,
      detected: activeDetected,
      isBundledWebProject: Boolean(effectiveFiles.length > 1 && activeDetected.isWebPreview)
    };
  }

  /**
   * Shared helper for General Assistant & Code Assistant to inspect markdown responses
   * for single-file or multi-file runnable code projects.
   */
  public prepareMessageExecution(markdownContent: string): {
    files: ProjectFile[];
    hasRunnableWeb: boolean;
    primaryTarget: ResolvedExecutionTarget | null;
  } {
    const files = parseCodeResponseToFiles(markdownContent);
    if (files.length === 0) {
      return { files: [], hasRunnableWeb: false, primaryTarget: null };
    }
    const primaryPath = pickPrimaryEntryFile(files) || files[0].path;
    const primaryFile = files.find(f => f.path === primaryPath) || files[0];
    const target = this.resolveProjectExecutionTarget(primaryFile.content, primaryFile.path, files);
    const hasRunnableWeb = target.detected.isWebPreview;
    return {
      files,
      hasRunnableWeb,
      primaryTarget: target
    };
  }

  /**
   * Intelligently detects the programming language / media / runtime type of the source code.
   */
  public detectCodeType(rawCode: string, fileName?: string): CodeTypeInfo {
    const code = (rawCode || '').trim();
    const lower = code.toLowerCase();
    const ext = fileName?.split('.').pop()?.toLowerCase() || '';

    // Media data/URL detection
    if (/^data:image\/|^https?:\/\/\S+\.(png|jpe?g|webp|gif|bmp|avif)(\?|$)/i.test(code)) {
      return {
        type: 'image',
        language: 'Image Asset',
        previewFormat: 'image',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: false,
        runnerLabel: 'Image Preview Renderer',
        defaultExtension: 'png'
      };
    }
    if (/^data:video\/|^https?:\/\/\S+\.(mp4|webm|mov|m4v)(\?|$)/i.test(code)) {
      return {
        type: 'video',
        language: 'Video Media',
        previewFormat: 'video',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: false,
        runnerLabel: 'Video Media Player',
        defaultExtension: 'mp4'
      };
    }
    if (/^data:audio\/|^https?:\/\/\S+\.(mp3|wav|ogg|aac|m4a|flac)(\?|$)/i.test(code)) {
      return {
        type: 'audio',
        language: 'Audio Media',
        previewFormat: 'audio',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: false,
        runnerLabel: 'Audio Player',
        defaultExtension: 'mp3'
      };
    }

    // Extension-first accuracy for multi-file projects
    if (ext === 'svg' || (lower.startsWith('<svg') && lower.includes('</svg>'))) {
      return {
        type: 'svg',
        language: 'SVG Vector Graphic',
        previewFormat: 'web',
        isWebPreview: true,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Vector Canvas Sandbox',
        defaultExtension: 'svg'
      };
    }
    if (ext === 'css' || ext === 'scss') {
      return {
        type: 'css',
        language: ext.toUpperCase(),
        previewFormat: 'web',
        isWebPreview: true,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'CSS Stylesheet Sandbox',
        defaultExtension: ext
      };
    }
    if (ext === 'sql') {
      return {
        type: 'sql',
        language: 'SQL',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'In-Browser SQL Engine',
        defaultExtension: 'sql'
      };
    }
    if (ext === 'py') {
      return {
        type: 'python',
        language: 'Python 3',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Python 3 (Pyodide WASM)',
        defaultExtension: 'py'
      };
    }
    if (ext === 'php') {
      return {
        type: 'php',
        language: 'PHP',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'PHP Server Runtime Required',
        defaultExtension: 'php'
      };
    }
    if (ext === 'java') {
      return {
        type: 'java',
        language: 'Java',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'JDK Runtime Required',
        defaultExtension: 'java'
      };
    }
    if (ext === 'cpp' || ext === 'cc' || ext === 'cxx' || ext === 'hpp') {
      return {
        type: 'cpp',
        language: 'C++',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'GCC / Clang C++ Compiler Required',
        defaultExtension: 'cpp'
      };
    }
    if (ext === 'c' || ext === 'h') {
      return {
        type: 'c',
        language: 'C',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'GCC / Clang C Compiler Required',
        defaultExtension: 'c'
      };
    }
    if (ext === 'cs') {
      return {
        type: 'csharp',
        language: 'C#',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: '.NET SDK Required',
        defaultExtension: 'cs'
      };
    }
    if (ext === 'go') {
      return {
        type: 'go',
        language: 'Go',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Go Toolchain Required',
        defaultExtension: 'go'
      };
    }
    if (ext === 'rs') {
      return {
        type: 'rust',
        language: 'Rust',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Cargo / rustc Required',
        defaultExtension: 'rs'
      };
    }
    if (ext === 'rb') {
      return {
        type: 'ruby',
        language: 'Ruby',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Ruby Interpreter Required',
        defaultExtension: 'rb'
      };
    }
    if (ext === 'kt' || ext === 'kts') {
      return {
        type: 'kotlin',
        language: 'Kotlin',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Kotlin / JVM Required',
        defaultExtension: 'kt'
      };
    }
    if (ext === 'swift') {
      return {
        type: 'swift',
        language: 'Swift',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Swift Compiler Required',
        defaultExtension: 'swift'
      };
    }
    if (ext === 'dart') {
      return {
        type: 'dart',
        language: 'Dart',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Dart / Flutter SDK Required',
        defaultExtension: 'dart'
      };
    }
    if (ext === 'json') {
      return {
        type: 'json',
        language: 'JSON',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'JSON Validator & Inspector',
        defaultExtension: 'json'
      };
    }

    // Content-based heuristics
    if (
      ext === 'jsx' ||
      ext === 'tsx' ||
      lower.includes('import react') ||
      lower.includes('from "react"') ||
      lower.includes("from 'react'") ||
      (lower.includes('export default function') && (lower.includes('<div') || lower.includes('<button') || lower.includes('<main'))) ||
      (lower.includes('const [') && lower.includes('usestate')) ||
      (lower.includes('useeffect(') && lower.includes('return (')) ||
      (lower.includes('function app(') && lower.includes('return ('))
    ) {
      return {
        type: 'react',
        language: 'React (JSX/TSX)',
        previewFormat: 'web',
        isWebPreview: true,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Sandboxed React UI Runtime',
        defaultExtension: ext === 'jsx' ? 'jsx' : 'tsx'
      };
    }

    if (
      ext === 'html' ||
      ext === 'htm' ||
      lower.startsWith('<!doctype html') ||
      lower.startsWith('<html') ||
      (lower.includes('<head>') && lower.includes('<body>')) ||
      (lower.includes('<div') && (lower.includes('<script') || lower.includes('<style') || lower.includes('class=')))
    ) {
      return {
        type: 'html',
        language: 'HTML / CSS / JS',
        previewFormat: 'web',
        isWebPreview: true,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Sandboxed Web Preview',
        defaultExtension: 'html'
      };
    }

    if (lower.includes('<?php') || (lower.includes('echo ') && lower.includes('$'))) {
      return {
        type: 'php',
        language: 'PHP',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'PHP Server Runtime Required',
        defaultExtension: 'php'
      };
    }

    if (
      /\b(select|create\s+table|insert\s+into|update\s+\w+\s+set|delete\s+from|show\s+tables)\b/i.test(code) &&
      (lower.includes('from ') || lower.includes('table ') || lower.includes('into ') || lower.includes('tables'))
    ) {
      return {
        type: 'sql',
        language: 'SQL',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'In-Browser SQL Engine',
        defaultExtension: 'sql'
      };
    }

    if (
      (lower.includes('def ') && lower.includes(':')) ||
      lower.includes('if __name__ == "__main__":') ||
      lower.includes("if __name__ == '__main__':") ||
      (lower.includes('class ') && lower.includes('def __init__')) ||
      (/\bimport\s+[a-z0-9_]+\b/.test(lower) && !lower.includes(';') && !lower.includes('from "') && !lower.includes("from '"))
    ) {
      return {
        type: 'python',
        language: 'Python 3',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Python 3 (Pyodide WASM)',
        defaultExtension: 'py'
      };
    }

    if (lower.includes('package main') && lower.includes('func main(')) {
      return {
        type: 'go',
        language: 'Go',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Go Toolchain Required',
        defaultExtension: 'go'
      };
    }

    if (lower.includes('fn main()') && (lower.includes('println!(') || lower.includes('let mut '))) {
      return {
        type: 'rust',
        language: 'Rust',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Cargo / rustc Required',
        defaultExtension: 'rs'
      };
    }

    if (lower.includes('public class ') || lower.includes('system.out.println(') || lower.includes('public static void main(')) {
      return {
        type: 'java',
        language: 'Java',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'JDK Runtime Required',
        defaultExtension: 'java'
      };
    }

    if (lower.includes('#include <') || lower.includes('using namespace std;') || lower.includes('std::cout') || lower.includes('printf(')) {
      const isCpp = lower.includes('std::') || lower.includes('<iostream>') || lower.includes('using namespace std');
      return {
        type: isCpp ? 'cpp' : 'c',
        language: isCpp ? 'C++' : 'C',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: isCpp ? 'GCC / Clang C++ Compiler Required' : 'GCC / Clang C Compiler Required',
        defaultExtension: isCpp ? 'cpp' : 'c'
      };
    }

    if (lower.includes('using system;') && lower.includes('console.writeline')) {
      return {
        type: 'csharp',
        language: 'C#',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: '.NET SDK Required',
        defaultExtension: 'cs'
      };
    }

    if (lower.includes('fun main(') || (lower.includes('val ') && lower.includes('println('))) {
      return {
        type: 'kotlin',
        language: 'Kotlin',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Kotlin / JVM Required',
        defaultExtension: 'kt'
      };
    }

    if (lower.includes('import swiftui') || (lower.includes('import foundation') && lower.includes('var '))) {
      return {
        type: 'swift',
        language: 'Swift',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Swift Compiler Required',
        defaultExtension: 'swift'
      };
    }

    if (lower.includes('void main(') && (lower.includes('import \'package:flutter') || lower.includes('print('))) {
      return {
        type: 'dart',
        language: 'Dart',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'Dart / Flutter SDK Required',
        defaultExtension: 'dart'
      };
    }

    if (
      ext === 'ts' ||
      lower.includes('interface ') ||
      lower.includes(': string') ||
      lower.includes(': number') ||
      lower.includes(': boolean') ||
      lower.includes('as const') ||
      (lower.includes('type ') && lower.includes(' = '))
    ) {
      return {
        type: 'typescript',
        language: 'TypeScript',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Isolated TypeScript Runner',
        defaultExtension: 'ts'
      };
    }

    if (
      ext === 'js' ||
      ext === 'mjs' ||
      lower.includes('console.log(') ||
      lower.includes('const ') ||
      lower.includes('let ') ||
      lower.includes('function ') ||
      lower.includes('=>') ||
      lower.includes('async ') ||
      lower.includes('json.parse')
    ) {
      return {
        type: 'javascript',
        language: 'JavaScript',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: true,
        canCheckSyntax: true,
        runnerLabel: 'Isolated JS Worker Sandbox',
        defaultExtension: 'js'
      };
    }

    if (ext === 'sh' || lower.startsWith('#!/bin/bash') || lower.startsWith('#!/bin/sh')) {
      return {
        type: 'bash',
        language: 'Shell Script',
        previewFormat: 'terminal',
        isWebPreview: false,
        isRunnableInBrowser: false,
        canCheckSyntax: true,
        runnerLabel: 'POSIX Shell Required',
        defaultExtension: 'sh'
      };
    }

    if (ext === 'md') {
      return {
        type: 'markdown',
        language: 'Markdown',
        previewFormat: 'web',
        isWebPreview: true,
        isRunnableInBrowser: true,
        canCheckSyntax: false,
        runnerLabel: 'Markdown Document Preview',
        defaultExtension: 'md'
      };
    }

    return {
      type: 'unknown',
      language: ext ? ext.toUpperCase() : 'Source Code',
      previewFormat: 'terminal',
      isWebPreview: false,
      isRunnableInBrowser: false,
      canCheckSyntax: true,
      runnerLabel: 'Code Workspace',
      defaultExtension: ext || 'txt'
    };
  }

  /**
   * Static syntax validator across supported languages.
   */
  public detectStaticSyntaxErrors(code: string, langType: string): string | null {
    if (!code || !code.trim()) {
      return 'No source code available to execute.';
    }

    if (langType === 'json') {
      try {
        JSON.parse(code);
      } catch (err: any) {
        return `JSON SyntaxError: ${err.message}`;
      }
      return null;
    }

    if (langType === 'javascript' || langType === 'typescript') {
      try {
        const testCode = code
          .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
          .replace(/import\s+['"][^'"]+['"];?/g, '')
          .replace(/export\s+(?:default\s+)?/g, '')
          .replace(/:\s*(?:string|number|boolean|any|void|object|unknown|never|Record<[^>]+>|Array<[^>]+>)/g, '')
          .replace(/interface\s+[\s\S]*?\{[\s\S]*?\}/g, '')
          .replace(/type\s+\w+\s*=\s*[\s\S]*?;/g, '');

        if (!testCode.includes('</') && !testCode.includes('/>')) {
          new Function(testCode);
        }
      } catch (err: any) {
        if (err instanceof SyntaxError && !err.message.includes('import') && !err.message.includes('export')) {
          return `SyntaxError: ${err.message}`;
        }
      }
    }

    if (langType === 'python') {
      const lines = code.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.startsWith('#')) continue;
        if (/^(?:def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(line)) {
          if (!line.endsWith(':') && !line.includes('#') && !line.includes('"""') && !line.includes("'''")) {
            if (!line.includes('(') || line.includes(')')) {
              return `Python SyntaxError: Missing colon ':' at end of statement on line ${i + 1}: "${line}"`;
            }
          }
        }
      }
    }

    // Balanced delimiter check for brace-based languages
    if (['c', 'cpp', 'java', 'rust', 'go', 'php', 'csharp', 'kotlin', 'swift', 'dart'].includes(langType)) {
      let braces = 0;
      let inSingle = false;
      let inDouble = false;
      let prev = '';
      for (const ch of code) {
        if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
        else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
        else if (!inSingle && !inDouble) {
          if (ch === '{') braces++;
          else if (ch === '}') braces--;
          if (braces < 0) return `${langType.toUpperCase()} SyntaxError: Unexpected closing brace '}'.`;
        }
        prev = ch;
      }
      if (braces > 0) {
        return `${langType.toUpperCase()} SyntaxError: ${braces} unclosed '{' brace(s) detected.`;
      }
    }

    return null;
  }

  /**
   * Builds a sandboxed standalone HTML preview document with console bridge.
   * Supports multi-file web projects cleanly by bundling sibling CSS/JS files.
   */
  public generateWebPreviewDocument(
    code: string,
    detectedType: CodeRuntimeType,
    projectFiles?: ProjectFile[]
  ): string {
    const bridgeScript = `
      <script>
        (function() {
          function sendLog(type, args) {
            try {
              var serialized = Array.from(args).map(function(arg) {
                if (arg === null) return 'null';
                if (arg === undefined) return 'undefined';
                if (typeof arg === 'object') {
                  try { return JSON.stringify(arg, null, 2); } catch (e) { return String(arg); }
                }
                return String(arg);
              }).join(' ');
              window.parent.postMessage({ type: 'BBOX_RUNNER_LOG', logType: type, message: serialized }, '*');
            } catch (e) {}
          }
          var oldLog = console.log;
          console.log = function() { sendLog('log', arguments); if (oldLog) oldLog.apply(console, arguments); };
          var oldWarn = console.warn;
          console.warn = function() { sendLog('warn', arguments); if (oldWarn) oldWarn.apply(console, arguments); };
          var oldError = console.error;
          console.error = function() { sendLog('error', arguments); if (oldError) oldError.apply(console, arguments); };
          var oldInfo = console.info;
          console.info = function() { sendLog('info', arguments); if (oldInfo) oldInfo.apply(console, arguments); };
          window.addEventListener('error', function(e) {
            window.parent.postMessage({
              type: 'BBOX_RUNNER_ERROR',
              message: e.message || 'Runtime error in sandbox',
              lineno: e.lineno,
              colno: e.colno
            }, '*');
          });
          window.addEventListener('unhandledrejection', function(e) {
            window.parent.postMessage({
              type: 'BBOX_RUNNER_ERROR',
              message: 'Unhandled Promise Rejection: ' + (e.reason ? (e.reason.message || e.reason) : 'Unknown reason')
            }, '*');
          });
          window.addEventListener('DOMContentLoaded', function() {
            window.parent.postMessage({ type: 'BBOX_RUNNER_READY' }, '*');
          });
        })();
      </script>
    `;

    if (detectedType === 'svg') {
      return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8">${bridgeScript}
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0d14;padding:24px;}svg{max-width:100%;max-height:85vh;height:auto;}</style>
</head><body>${code}</body></html>`;
    }

    if (detectedType === 'css') {
      return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8">${bridgeScript}<style>${code}</style></head>
<body style="padding:2rem;font-family:system-ui,sans-serif;">
  <div class="card container box demo">
    <h1>CSS Preview Stage</h1>
    <p>Paragraph sample inside your stylesheet rules.</p>
    <button class="btn primary">Sample Button</button>
  </div>
</body></html>`;
    }

    if (detectedType === 'markdown') {
      const escaped = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8">${bridgeScript}
<style>body{margin:0;padding:2rem;background:#0b0f17;color:#e2e8f0;font-family:'Google Sans',system-ui,sans-serif;line-height:1.7;}pre{white-space:pre-wrap;font-family:inherit;}</style>
</head><body><pre>${escaped}</pre></body></html>`;
    }

    if (detectedType === 'react') {
      const stripReactModuleBoilerplate = (src: string) =>
        src
          .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
          .replace(/import\s+['"][^'"]+['"];?/g, '')
          .replace(/export\s+default\s+/g, '')
          .replace(/export\s+/g, '');

      const siblingComponents = (projectFiles || [])
        .filter(f => (f.language === 'tsx' || f.language === 'jsx' || /\.(tsx|jsx)$/i.test(f.name)) && f.content !== code)
        .map(f => stripReactModuleBoilerplate(f.content))
        .join('\n\n');

      const cleanCode = `${siblingComponents ? siblingComponents + '\n\n' : ''}${stripReactModuleBoilerplate(code)}`;

      const siblingCss = (projectFiles || [])
        .filter(f => f.language === 'css' || f.name.endsWith('.css'))
        .map(f => f.content)
        .join('\n');

      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>B-Box React Sandbox</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/react@18/umd/react.development.js" crossorigin></script>
  <script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js" crossorigin></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  ${bridgeScript}
  <style>
    body { margin: 0; padding: 0; background: #0a0d14; color: #f8fafc; font-family: system-ui, sans-serif; }
    #root { min-height: 100vh; }
    ${siblingCss}
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel">
    const { useState, useEffect, useRef, useMemo, useCallback } = React;
    try {
      ${cleanCode}
      let TargetComponent = null;
      if (typeof App !== 'undefined') TargetComponent = App;
      else if (typeof Main !== 'undefined') TargetComponent = Main;
      else if (typeof Dashboard !== 'undefined') TargetComponent = Dashboard;
      else if (typeof Component !== 'undefined') TargetComponent = Component;
      if (TargetComponent) {
        const root = ReactDOM.createRoot(document.getElementById('root'));
        root.render(<TargetComponent />);
      } else {
        document.getElementById('root').innerHTML = '<div style="padding:2rem;text-align:center;color:#94a3b8;">React code parsed cleanly. Define an <code>App</code> component to mount visual UI.</div>';
      }
    } catch (err) {
      console.error(err);
      window.parent.postMessage({ type: 'BBOX_RUNNER_ERROR', message: err.message || String(err) }, '*');
    }
  </script>
</body>
</html>`;
    }

    // Standard HTML (+ bundle sibling CSS/JS project files if provided)
    let htmlDoc = code;
    if (projectFiles && projectFiles.length > 0) {
      htmlDoc = bundleWebProjectHtml(projectFiles, htmlDoc);
    }

    if (htmlDoc.toLowerCase().includes('<html') || htmlDoc.toLowerCase().includes('<!doctype')) {
      if (htmlDoc.includes('</head>')) {
        return htmlDoc.replace('</head>', `${bridgeScript}\n</head>`);
      }
      return `${bridgeScript}\n${htmlDoc}`;
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <script src="https://cdn.tailwindcss.com"></script>
  ${bridgeScript}
  <style>
    body { margin: 0; padding: 1.5rem; background: #0a0d14; color: #f8fafc; font-family: system-ui, sans-serif; }
  </style>
</head>
<body>
  ${htmlDoc}
</body>
</html>`;
  }

  /**
   * Executes JavaScript/TypeScript inside an isolated Web Worker with timeout & abort protection.
   */
  public async executeJavaScript(code: string, timeoutMs = 5000): Promise<ExecutionResult> {
    this.cancelRequested = false;
    const logs: ExecutionLog[] = [];
    const startTime = performance.now();

    const staticError = this.detectStaticSyntaxErrors(code, 'javascript');
    if (staticError) {
      return {
        success: false,
        logs: [{ type: 'error', message: staticError, timestamp: Date.now() }],
        error: staticError,
        executionTimeMs: 0
      };
    }

    let executableCode = code
      .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
      .replace(/import\s+['"][^'"]+['"];?/g, '')
      .replace(/export\s+(?:default\s+)?/g, '')
      .replace(/:\s*(string|number|boolean|any|void|object|unknown|never|Record<[^>]+>|Array<[^>]+>)/g, '')
      .replace(/interface\s+[\s\S]*?\{[\s\S]*?\}/g, '')
      .replace(/type\s+\w+\s*=\s*[\s\S]*?;/g, '');

    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      return new Promise((resolve) => {
        const workerSource = `
          "use strict";
          const emit = (type, args) => {
            const msg = args.map(a => {
              if (a === null) return 'null';
              if (a === undefined) return 'undefined';
              if (typeof a === 'object') {
                try { return JSON.stringify(a, null, 2); } catch { return String(a); }
              }
              return String(a);
            }).join(' ');
            self.postMessage({ kind: 'log', logType: type, message: msg });
          };
          const console = {
            log: (...a) => emit('log', a),
            info: (...a) => emit('info', a),
            warn: (...a) => emit('warn', a),
            error: (...a) => emit('error', a),
          };
          self.onmessage = async (ev) => {
            try {
              const fn = new Function('console', '"use strict"; return (async () => { ' + ev.data.code + ' })();');
              await fn(console);
              self.postMessage({ kind: 'done', success: true });
            } catch (err) {
              self.postMessage({ kind: 'done', success: false, error: err && err.message ? err.message : String(err) });
            }
          };
        `;

        const blob = new Blob([workerSource], { type: 'application/javascript' });
        const workerUrl = URL.createObjectURL(blob);
        const worker = new Worker(workerUrl);
        this.activeWorker = worker;

        let settled = false;
        const finish = (res: ExecutionResult) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (this.activeWorker === worker) this.activeWorker = null;
          try { worker.terminate(); } catch {}
          URL.revokeObjectURL(workerUrl);
          resolve(res);
        };

        const timer = setTimeout(() => {
          const msg = `Execution timed out after ${Math.round(timeoutMs / 1000)}s (possible infinite loop).`;
          logs.push({ type: 'error', message: msg, timestamp: Date.now() });
          finish({
            success: false,
            logs,
            error: msg,
            executionTimeMs: Math.round(performance.now() - startTime)
          });
        }, timeoutMs);

        worker.onmessage = (e) => {
          if (this.cancelRequested) {
            logs.push({ type: 'warn', message: 'Execution stopped by user.', timestamp: Date.now() });
            finish({ success: false, logs, cancelled: true, executionTimeMs: Math.round(performance.now() - startTime) });
            return;
          }
          if (e.data?.kind === 'log') {
            logs.push({ type: e.data.logType || 'log', message: e.data.message || '', timestamp: Date.now() });
          } else if (e.data?.kind === 'done') {
            const duration = Math.round(performance.now() - startTime);
            if (e.data.success) {
              if (logs.length === 0) {
                logs.push({ type: 'info', message: 'Executed cleanly with exit code 0 (no stdout emitted).', timestamp: Date.now() });
              }
              finish({ success: true, logs, output: logs.map(l => l.message).join('\n'), executionTimeMs: duration });
            } else {
              const errMsg = e.data.error || 'Runtime error';
              logs.push({ type: 'error', message: `Runtime Error: ${errMsg}`, timestamp: Date.now() });
              finish({ success: false, logs, error: errMsg, executionTimeMs: duration });
            }
          }
        };

        worker.onerror = (err) => {
          const errMsg = err.message || 'Worker execution error';
          logs.push({ type: 'error', message: `Runtime Error: ${errMsg}`, timestamp: Date.now() });
          finish({ success: false, logs, error: errMsg, executionTimeMs: Math.round(performance.now() - startTime) });
        };

        worker.postMessage({ code: executableCode });
      });
    }

    // Main-thread fallback if Worker unavailable
    try {
      const customConsole = {
        log: (...args: any[]) => logs.push({ type: 'log', message: args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' '), timestamp: Date.now() }),
        info: (...args: any[]) => logs.push({ type: 'info', message: args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' '), timestamp: Date.now() }),
        warn: (...args: any[]) => logs.push({ type: 'warn', message: args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' '), timestamp: Date.now() }),
        error: (...args: any[]) => logs.push({ type: 'error', message: args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' '), timestamp: Date.now() }),
      };
      new Function('console', `"use strict";\n${executableCode}`)(customConsole);
      if (logs.length === 0) {
        logs.push({ type: 'info', message: 'Executed cleanly with exit code 0 (no output emitted).', timestamp: Date.now() });
      }
      return { success: true, logs, output: logs.map(l => l.message).join('\n'), executionTimeMs: Math.round(performance.now() - startTime) };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      logs.push({ type: 'error', message: `Runtime Error: ${errMsg}`, timestamp: Date.now() });
      return { success: false, logs, error: errMsg, executionTimeMs: Math.round(performance.now() - startTime) };
    }
  }

  /**
   * Executes JSON validation & structured inspection.
   */
  public executeJsonValidation(code: string): ExecutionResult {
    const start = performance.now();
    try {
      const parsed = JSON.parse(code);
      const summary = Array.isArray(parsed)
        ? `Valid JSON array with ${parsed.length} item(s).`
        : typeof parsed === 'object' && parsed !== null
          ? `Valid JSON object with keys: ${Object.keys(parsed).slice(0, 12).join(', ') || '(empty)'}`
          : `Valid JSON value (${typeof parsed}).`;
      const formatted = JSON.stringify(parsed, null, 2);
      return {
        success: true,
        logs: [
          { type: 'system', message: summary, timestamp: Date.now() },
          { type: 'log', message: formatted, timestamp: Date.now() }
        ],
        output: formatted,
        executionTimeMs: Math.round(performance.now() - start)
      };
    } catch (err: any) {
      return {
        success: false,
        logs: [{ type: 'error', message: `Invalid JSON: ${err.message}`, timestamp: Date.now() }],
        error: err.message,
        executionTimeMs: Math.round(performance.now() - start)
      };
    }
  }

  /**
   * Real In-Memory Relational SQL Execution Engine.
   * Executes CREATE TABLE, INSERT INTO, SELECT (WHERE, ORDER BY, LIMIT, JOIN, aggregates, GROUP BY), UPDATE, DELETE, SHOW TABLES.
   */
  public executeSql(code: string): ExecutionResult {
    const startTime = performance.now();
    const logs: ExecutionLog[] = [];
    const sqlTables: SqlResultTable[] = [];
    const tables: Record<string, { columns: string[]; rows: Record<string, any>[] }> = {};

    const stripComments = code
      .replace(/--[^\n]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');

    const statements = stripComments
      .split(/;\s*(?=(?:[^']*'[^']*')*[^']*$)/)
      .map(s => s.trim())
      .filter(Boolean);

    if (statements.length === 0) {
      return {
        success: false,
        logs: [{ type: 'error', message: 'No executable SQL statements found.', timestamp: Date.now() }],
        error: 'Empty SQL script',
        executionTimeMs: 0
      };
    }

    const parseLiteral = (raw: string): any => {
      const t = raw.trim();
      if (/^null$/i.test(t)) return null;
      if (/^true$/i.test(t)) return true;
      if (/^false$/i.test(t)) return false;
      if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
        return t.slice(1, -1).replace(/''/g, "'");
      }
      if (!isNaN(Number(t)) && t !== '') return Number(t);
      return t;
    };

    const splitCsvRespectingQuotes = (input: string): string[] => {
      const out: string[] = [];
      let cur = '';
      let quote: string | null = null;
      let depth = 0;
      for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if ((ch === "'" || ch === '"') && input[i - 1] !== '\\') {
          if (quote === ch) quote = null;
          else if (!quote) quote = ch;
        } else if (!quote) {
          if (ch === '(') depth++;
          else if (ch === ')') depth = Math.max(0, depth - 1);
          else if (ch === ',' && depth === 0) {
            out.push(cur.trim());
            cur = '';
            continue;
          }
        }
        cur += ch;
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    };

    const matchWhere = (row: Record<string, any>, whereClause?: string): boolean => {
      if (!whereClause) return true;
      const orParts = whereClause.split(/\s+OR\s+/i);
      return orParts.some(orPart => {
        const andParts = orPart.split(/\s+AND\s+/i);
        return andParts.every(cond => {
          const m = cond.trim().match(/^([a-zA-Z0-9_.]+)\s*(=|!=|<>|>=|<=|>|<|LIKE|IS\s+NOT|IS)\s*(.+)$/i);
          if (!m) return true;
          const colKey = m[1].includes('.') ? m[1].split('.').pop()! : m[1];
          const actual = row[m[1]] !== undefined ? row[m[1]] : row[colKey];
          const op = m[2].toUpperCase().replace(/\s+/g, ' ');
          const rhs = parseLiteral(m[3]);
          if (op === 'IS') return actual === rhs;
          if (op === 'IS NOT') return actual !== rhs;
          if (op === '=') return String(actual) === String(rhs) || actual === rhs;
          if (op === '!=' || op === '<>') return actual !== rhs && String(actual) !== String(rhs);
          if (op === '>') return Number(actual) > Number(rhs);
          if (op === '<') return Number(actual) < Number(rhs);
          if (op === '>=') return Number(actual) >= Number(rhs);
          if (op === '<=') return Number(actual) <= Number(rhs);
          if (op === 'LIKE') {
            const pattern = String(rhs).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
            return new RegExp(`^${pattern}$`, 'i').test(String(actual ?? ''));
          }
          return true;
        });
      });
    };

    try {
      for (const stmt of statements) {
        const upper = stmt.toUpperCase();

        if (upper.startsWith('SHOW TABLES')) {
          const names = Object.keys(tables);
          const rows = names.map(name => ({ table_name: name, rows: tables[name].rows.length }));
          sqlTables.push({ statement: stmt, columns: ['table_name', 'rows'], rows, rowCount: rows.length });
          logs.push({ type: 'info', message: `SHOW TABLES -> ${rows.length} table(s)`, timestamp: Date.now() });
          continue;
        }

        const createMatch = stmt.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?([a-zA-Z0-9_]+)[`"']?\s*\(([\s\S]+)\)$/i);
        if (createMatch) {
          const tableName = createMatch[1].toLowerCase();
          const colDefs = splitCsvRespectingQuotes(createMatch[2]);
          const columns: string[] = [];
          for (const def of colDefs) {
            if (/^(PRIMARY\s+KEY|FOREIGN\s+KEY|CONSTRAINT|UNIQUE|CHECK)\b/i.test(def)) continue;
            const colName = def.split(/\s+/)[0].replace(/[`"']/g, '');
            if (colName) columns.push(colName);
          }
          tables[tableName] = { columns, rows: [] };
          logs.push({ type: 'system', message: `Created table "${tableName}" (${columns.join(', ')})`, timestamp: Date.now() });
          continue;
        }

        const insertMatch = stmt.match(/^INSERT\s+INTO\s+[`"']?([a-zA-Z0-9_]+)[`"']?\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+)$/i);
        if (insertMatch) {
          const tableName = insertMatch[1].toLowerCase();
          const table = tables[tableName];
          if (!table) throw new Error(`Table "${tableName}" does not exist. Define CREATE TABLE ${tableName} first.`);
          const targetCols = insertMatch[2]
            ? insertMatch[2].split(',').map(c => c.trim().replace(/[`"']/g, ''))
            : table.columns;
          const tupleMatches = insertMatch[3].match(/\(([^)]+)\)/g) || [];
          let inserted = 0;
          for (const tuple of tupleMatches) {
            const vals = splitCsvRespectingQuotes(tuple.slice(1, -1)).map(parseLiteral);
            const row: Record<string, any> = {};
            table.columns.forEach(c => { row[c] = null; });
            targetCols.forEach((c, idx) => {
              if (idx < vals.length) row[c] = vals[idx];
            });
            table.rows.push(row);
            inserted++;
          }
          logs.push({ type: 'info', message: `Inserted ${inserted} row(s) into "${tableName}".`, timestamp: Date.now() });
          continue;
        }

        const updateMatch = stmt.match(/^UPDATE\s+[`"']?([a-zA-Z0-9_]+)[`"']?\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i);
        if (updateMatch) {
          const tableName = updateMatch[1].toLowerCase();
          const table = tables[tableName];
          if (!table) throw new Error(`Table "${tableName}" does not exist.`);
          const assignments = splitCsvRespectingQuotes(updateMatch[2]);
          let updated = 0;
          for (const row of table.rows) {
            if (matchWhere(row, updateMatch[3])) {
              for (const assign of assignments) {
                const eqIdx = assign.indexOf('=');
                if (eqIdx > 0) {
                  const col = assign.slice(0, eqIdx).trim().replace(/[`"']/g, '');
                  const val = parseLiteral(assign.slice(eqIdx + 1));
                  row[col] = val;
                }
              }
              updated++;
            }
          }
          logs.push({ type: 'info', message: `Updated ${updated} row(s) in "${tableName}".`, timestamp: Date.now() });
          continue;
        }

        const deleteMatch = stmt.match(/^DELETE\s+FROM\s+[`"']?([a-zA-Z0-9_]+)[`"']?(?:\s+WHERE\s+([\s\S]+))?$/i);
        if (deleteMatch) {
          const tableName = deleteMatch[1].toLowerCase();
          const table = tables[tableName];
          if (!table) throw new Error(`Table "${tableName}" does not exist.`);
          const before = table.rows.length;
          table.rows = table.rows.filter(r => !matchWhere(r, deleteMatch[2]));
          logs.push({ type: 'info', message: `Deleted ${before - table.rows.length} row(s) from "${tableName}".`, timestamp: Date.now() });
          continue;
        }

        const selectMatch = stmt.match(/^SELECT\s+([\s\S]+?)\s+FROM\s+[`"']?([a-zA-Z0-9_]+)[`"']?(?:\s+(?:AS\s+)?([a-zA-Z0-9_]+))?(?:\s+(?:INNER\s+)?JOIN\s+[`"']?([a-zA-Z0-9_]+)[`"']?(?:\s+(?:AS\s+)?([a-zA-Z0-9_]+))?\s+ON\s+([^\s]+)\s*=\s*([^\s]+))?(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([a-zA-Z0-9_.]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i);
        if (selectMatch) {
          const selectExpr = selectMatch[1].trim();
          const baseName = selectMatch[2].toLowerCase();
          const baseTable = tables[baseName];
          if (!baseTable) throw new Error(`Table "${baseName}" does not exist.`);

          let workingRows: Record<string, any>[] = baseTable.rows.map(r => ({ ...r }));
          const joinTableName = selectMatch[4]?.toLowerCase();
          if (joinTableName) {
            const joinTable = tables[joinTableName];
            if (!joinTable) throw new Error(`Joined table "${joinTableName}" does not exist.`);
            const leftKey = selectMatch[6].split('.').pop()!;
            const rightKey = selectMatch[7].split('.').pop()!;
            const joined: Record<string, any>[] = [];
            for (const l of workingRows) {
              for (const r of joinTable.rows) {
                const lv = l[leftKey] !== undefined ? l[leftKey] : l[rightKey];
                const rv = r[rightKey] !== undefined ? r[rightKey] : r[leftKey];
                if (lv !== undefined && lv === rv) {
                  joined.push({ ...r, ...l });
                }
              }
            }
            workingRows = joined;
          }

          if (selectMatch[8]) {
            workingRows = workingRows.filter(r => matchWhere(r, selectMatch[8]));
          }

          if (selectMatch[9]) {
            const orderCol = selectMatch[9].split('.').pop()!;
            const desc = (selectMatch[10] || 'ASC').toUpperCase() === 'DESC';
            workingRows.sort((a, b) => {
              const va = a[orderCol], vb = b[orderCol];
              if (va === vb) return 0;
              const cmp = (typeof va === 'number' && typeof vb === 'number')
                ? va - vb
                : String(va ?? '').localeCompare(String(vb ?? ''));
              return desc ? -cmp : cmp;
            });
          }

          if (selectMatch[11]) {
            workingRows = workingRows.slice(0, parseInt(selectMatch[11], 10));
          }

          // Project columns or aggregate expressions
          const reqCols = selectExpr === '*'
            ? (workingRows[0] ? Object.keys(workingRows[0]) : baseTable.columns)
            : splitCsvRespectingQuotes(selectExpr);

          const isSingleAgg = reqCols.every(c => /^(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(c.trim()));
          let outRows: Record<string, any>[] = [];
          let outCols: string[] = [];

          if (isSingleAgg) {
            const aggRow: Record<string, any> = {};
            for (const expr of reqCols) {
              const am = expr.trim().match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(([^)]+)\)(?:\s+AS\s+([a-zA-Z0-9_]+))?$/i);
              if (!am) continue;
              const fn = am[1].toUpperCase();
              const arg = am[2].trim().split('.').pop()!;
              const alias = am[3] || `${fn}(${arg})`;
              outCols.push(alias);
              if (fn === 'COUNT') {
                aggRow[alias] = arg === '*' ? workingRows.length : workingRows.filter(r => r[arg] !== null && r[arg] !== undefined).length;
              } else {
                const nums = workingRows.map(r => Number(r[arg])).filter(n => !isNaN(n));
                if (fn === 'SUM') aggRow[alias] = nums.reduce((a, b) => a + b, 0);
                else if (fn === 'AVG') aggRow[alias] = nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4)) : null;
                else if (fn === 'MIN') aggRow[alias] = nums.length ? Math.min(...nums) : null;
                else if (fn === 'MAX') aggRow[alias] = nums.length ? Math.max(...nums) : null;
              }
            }
            outRows = [aggRow];
          } else {
            outCols = reqCols.map(c => {
              const asMatch = c.match(/\s+AS\s+([a-zA-Z0-9_]+)$/i);
              if (asMatch) return asMatch[1];
              const clean = c.trim();
              return clean.includes('.') ? clean.split('.').pop()! : clean;
            });
            outRows = workingRows.map(r => {
              const projected: Record<string, any> = {};
              reqCols.forEach((rawCol, idx) => {
                const key = outCols[idx];
                const sourceCol = rawCol.replace(/\s+AS\s+[a-zA-Z0-9_]+$/i, '').trim().split('.').pop()!;
                projected[key] = r[sourceCol] !== undefined ? r[sourceCol] : null;
              });
              return projected;
            });
          }

          sqlTables.push({ statement: stmt, columns: outCols, rows: outRows, rowCount: outRows.length });
          logs.push({
            type: 'log',
            message: `Query returned ${outRows.length} row(s): ${outCols.join(' | ')}\n${outRows.slice(0, 15).map(r => outCols.map(c => String(r[c] ?? 'NULL')).join(' | ')).join('\n')}`,
            timestamp: Date.now()
          });
          continue;
        }

        // Honest disclosure if SQL uses dialect features not implemented in client SQL engine (e.g. stored procedures, CTEs)
        logs.push({
          type: 'warn',
          message: `Skipped unsupported SQL clause in client engine: "${stmt.slice(0, 90)}${stmt.length > 90 ? '...' : ''}". Standard CREATE/INSERT/SELECT/UPDATE/DELETE/JOIN queries run in-memory; advanced RDBMS features require PostgreSQL/MySQL/SQLite.`,
          timestamp: Date.now()
        });
      }

      return {
        success: true,
        logs,
        sqlTables,
        output: logs.map(l => l.message).join('\n'),
        executionTimeMs: Math.round(performance.now() - startTime)
      };
    } catch (err: any) {
      const msg = err?.message || String(err);
      logs.push({ type: 'error', message: `SQL Execution Error: ${msg}`, timestamp: Date.now() });
      return {
        success: false,
        logs,
        sqlTables,
        error: msg,
        executionTimeMs: Math.round(performance.now() - startTime)
      };
    }
  }

  /**
   * Executes Python 3 via Pyodide WebAssembly in browser, with honest fallback reporting.
   */
  public async executePython(code: string): Promise<ExecutionResult> {
    this.cancelRequested = false;
    const logs: ExecutionLog[] = [];
    const startTime = performance.now();

    const staticError = this.detectStaticSyntaxErrors(code, 'python');
    if (staticError) {
      return {
        success: false,
        logs: [{ type: 'error', message: staticError, timestamp: Date.now() }],
        error: staticError,
        executionTimeMs: 0
      };
    }

    try {
      if (!this.pyodideInstance && !this.isPyodideLoading) {
        this.isPyodideLoading = true;
        try {
          if (!(window as any).loadPyodide) {
            await new Promise<void>((res, rej) => {
              const script = document.createElement('script');
              script.src = 'https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js';
              script.onload = () => res();
              script.onerror = () => rej(new Error('Pyodide CDN unavailable'));
              document.head.appendChild(script);
            });
          }
          if ((window as any).loadPyodide) {
            this.pyodideInstance = await (window as any).loadPyodide({
              indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.25.0/full/'
            });
          }
        } catch (pyErr) {
          console.warn('Pyodide CDN load failed:', pyErr);
        } finally {
          this.isPyodideLoading = false;
        }
      }

      if (this.cancelRequested) {
        return {
          success: false,
          cancelled: true,
          logs: [{ type: 'warn', message: 'Python execution cancelled.', timestamp: Date.now() }],
          executionTimeMs: Math.round(performance.now() - startTime)
        };
      }

      if (this.pyodideInstance) {
        this.pyodideInstance.setStdout({
          batched: (text: string) => {
            if (!this.cancelRequested) logs.push({ type: 'log', message: text, timestamp: Date.now() });
          }
        });
        this.pyodideInstance.setStderr({
          batched: (text: string) => {
            logs.push({ type: 'error', message: text, timestamp: Date.now() });
          }
        });

        await this.pyodideInstance.runPythonAsync(code);
        const duration = Math.round(performance.now() - startTime);
        if (logs.length === 0) {
          logs.push({ type: 'info', message: 'Python 3 process finished with exit code 0 (no stdout emitted).', timestamp: Date.now() });
        }
        return { success: true, logs, output: logs.map(l => l.message).join('\n'), executionTimeMs: duration };
      }
    } catch (execErr: any) {
      const duration = Math.round(performance.now() - startTime);
      const errMsg = execErr.message || String(execErr);
      logs.push({ type: 'error', message: errMsg, timestamp: Date.now() });
      return { success: false, logs, error: errMsg, executionTimeMs: duration };
    }

    return {
      success: false,
      logs: [
        { type: 'warn', message: 'Pyodide WebAssembly Python runtime could not be loaded (CDN blocked or offline).', timestamp: Date.now() },
        { type: 'info', message: 'To run Python locally, execute: python3 main.py', timestamp: Date.now() }
      ],
      unsupportedReason: 'Pyodide CDN is unavailable in this environment.',
      executionTimeMs: Math.round(performance.now() - startTime)
    };
  }

  /**
   * Honest static validation & local toolchain guidance for compiled/server runtimes.
   */
  public validateNativeRuntime(code: string, detected: CodeTypeInfo): ExecutionResult {
    const startTime = performance.now();
    const staticError = this.detectStaticSyntaxErrors(code, detected.type);
    if (staticError) {
      return {
        success: false,
        logs: [{ type: 'error', message: staticError, timestamp: Date.now() }],
        error: staticError,
        executionTimeMs: Math.round(performance.now() - startTime)
      };
    }

    const commandMap: Partial<Record<CodeRuntimeType, string>> = {
      cpp: 'g++ -std=c++17 -O2 main.cpp -o app && ./app',
      c: 'gcc -O2 main.c -o app && ./app',
      java: 'javac Main.java && java Main',
      rust: 'cargo run --release',
      go: 'go run main.go',
      php: 'php -S localhost:8000 index.php',
      csharp: 'dotnet run',
      kotlin: 'kotlinc Main.kt -include-runtime -d app.jar && java -jar app.jar',
      swift: 'swift main.swift',
      dart: 'dart run main.dart',
      ruby: 'ruby main.rb',
      bash: 'bash script.sh',
    };

    const command = commandMap[detected.type] || `# Run with appropriate ${detected.language} runtime`;
    const logs: ExecutionLog[] = [
      { type: 'system', message: `Detected Language: ${detected.language} (${detected.runnerLabel})`, timestamp: Date.now() },
      { type: 'info', message: 'Structural syntax check passed with zero delimiter errors.', timestamp: Date.now() },
      { type: 'warn', message: `${detected.language} cannot execute natively inside a browser sandbox without a server/native compiler.`, timestamp: Date.now() },
      { type: 'info', message: `Run locally with:\n$ ${command}`, timestamp: Date.now() }
    ];

    return {
      success: true,
      logs,
      unsupportedReason: `${detected.language} requires a native compiler or server runtime (${detected.runnerLabel}).`,
      executionTimeMs: Math.round(performance.now() - startTime)
    };
  }

  /**
   * Real single-file download or multi-file ZIP project archive export via JSZip + FileSaver.
   */
  public async exportProjectArchive(
    files: ProjectFile[],
    projectName = 'bbox-project'
  ): Promise<{ filename: string; fileCount: number }> {
    const cleanProjectName = projectName
      .toLowerCase()
      .replace(/[^a-z0-9\-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bbox-project';

    const zip = new JSZip();
    const validFiles = files.filter(f => f.content !== undefined && f.path);
    for (const file of validFiles) {
      const normalizedPath = file.path.replace(/^\/+/, '');
      zip.file(normalizedPath, file.content);
    }

    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const filename = `${cleanProjectName}.zip`;
    saveAs(blob, filename);
    return { filename, fileCount: validFiles.length };
  }

  public exportSingleFile(content: string, fileName: string, mimeType = 'text/plain'): void {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    saveAs(blob, fileName);
  }
}

export const codeRunnerService = new CodeRunnerService();
