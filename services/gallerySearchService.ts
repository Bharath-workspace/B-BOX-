import { GalleryItem } from './galleryService';

export interface SearchRankedItem {
  item: GalleryItem;
  score: number;
  matchedTerms: string[];
}

/**
 * Intelligent Multi-Term Semantic Ranking Engine for B-Box Visual Memory Search
 * Combines exact matching, token overlap, scene details, tags, prompts, and timestamps.
 */
export function searchGalleryItems(items: GalleryItem[], query: string): GalleryItem[] {
  const trimmed = (query || '').trim().toLowerCase();
  if (!trimmed) {
    // Default order: newest first
    return [...items].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  // Tokenize query into distinct search terms (remove punctuation and small stop words)
  const queryTokens = trimmed
    .split(/[\s,.;:!?\-_/]+/)
    .filter(token => token.length >= 2);

  if (queryTokens.length === 0) {
    return [...items].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  const scoredItems: SearchRankedItem[] = items.map(item => {
    let score = 0;
    const matchedTerms: string[] = [];

    const promptText = (item.prompt || '').toLowerCase();
    const idText = (item.id || '').toLowerCase();
    const ratioText = (item.aspectRatio || '').toLowerCase();
    const tags = (item as any).tags || [];
    const tagsText = Array.isArray(tags) ? tags.join(' ').toLowerCase() : '';
    const descriptionText = ((item as any).description || '').toLowerCase();

    const fullSearchCorpus = `${promptText} ${tagsText} ${descriptionText} ${ratioText} ${idText}`;

    // 1. Exact full-query phrase match (Highest Priority)
    if (fullSearchCorpus.includes(trimmed)) {
      score += 100;
      matchedTerms.push(trimmed);
    }

    // 2. Multi-term token matching
    let tokensMatchedCount = 0;
    queryTokens.forEach(token => {
      let tokenMatched = false;

      // Direct word boundary match in prompt
      const wordRegex = new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i');
      if (wordRegex.test(promptText)) {
        score += 35;
        tokenMatched = true;
      } else if (promptText.includes(token)) {
        score += 20;
        tokenMatched = true;
      }

      // Match in tags or recognized keywords
      if (tagsText.includes(token)) {
        score += 25;
        tokenMatched = true;
      }

      // Match in visual description
      if (descriptionText.includes(token)) {
        score += 20;
        tokenMatched = true;
      }

      if (tokenMatched) {
        tokensMatchedCount++;
        if (!matchedTerms.includes(token)) {
          matchedTerms.push(token);
        }
      }
    });

    // 3. Multi-term synergy bonus: if all tokens match, give substantial boost
    if (tokensMatchedCount === queryTokens.length && queryTokens.length > 1) {
      score += 50 * queryTokens.length;
    } else if (tokensMatchedCount > 1) {
      score += 15 * tokensMatchedCount;
    }

    // 4. Slight recency tie-breaker (newer images get small fractional boost)
    if (item.createdAt) {
      const daysOld = (Date.now() - item.createdAt) / (1000 * 60 * 60 * 24);
      const recencyBoost = Math.max(0, 5 - Math.min(5, daysOld * 0.1));
      score += recencyBoost;
    }

    return {
      item,
      score,
      matchedTerms
    };
  });

  // Filter items that have at least one meaningful match
  const filtered = scoredItems.filter(ranked => ranked.score > 0);

  // Sort by score descending; if score is equal, newest first
  filtered.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return (b.item.createdAt || 0) - (a.item.createdAt || 0);
  });

  return filtered.map(ranked => ranked.item);
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
