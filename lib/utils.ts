
export function extractCodeSnippet(content: string): string | null {
  const codeBlockRegex = /```(?:\w+)?\n([\s\S]*?)```/g;
  const matches = [...content.matchAll(codeBlockRegex)];
  if (matches.length > 0) {
    // Return the last code block found
    return matches[matches.length - 1][1].trim();
  }
  return null;
}

export function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

export function sanitizeForFirestore(obj: any): any {
  if (obj === undefined) return null;
  if (Array.isArray(obj)) return obj.map(sanitizeForFirestore);
  if (typeof obj === 'object' && obj !== null) {
      const sanitized: any = {};
      for (const key in obj) {
          if (obj[key] !== undefined) {
              let value = obj[key];
              // Firestore document limit is 1MB. We truncate individual large strings to be safe.
              // 800,000 characters is roughly 0.8MB, leaving room for other fields.
              if (typeof value === 'string' && value.length > 800000) {
                  console.warn(`Truncating large field ${key} for Firestore (original length: ${value.length})`);
                  value = value.substring(0, 800000) + "... [Content Truncated due to size limits]";
              }
              sanitized[key] = sanitizeForFirestore(value);
          }
      }
      return sanitized;
  }
  return obj;
}
