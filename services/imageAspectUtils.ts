/**
 * Aspect Ratio Detection and Styling Utility for B-Box AI
 * Supports explicit ratios (16:9, 9:16, 1:1, 4:3, 3:4) and natural language descriptions.
 * Defaults to 16:9 landscape.
 */

export type SupportedAspectRatio = '16:9' | '9:16' | '1:1' | '4:3' | '3:4';

export interface AspectRatioInfo {
  ratio: SupportedAspectRatio;
  label: string;
  cssClass: string;
  fraction: number; // width / height
  containerStyle: { aspectRatio: string };
}

export const ASPECT_RATIO_CONFIGS: Record<SupportedAspectRatio, AspectRatioInfo> = {
  '16:9': {
    ratio: '16:9',
    label: 'Landscape (16:9)',
    cssClass: 'aspect-video',
    fraction: 16 / 9,
    containerStyle: { aspectRatio: '16 / 9' }
  },
  '9:16': {
    ratio: '9:16',
    label: 'Portrait / Story (9:16)',
    cssClass: 'aspect-[9/16]',
    fraction: 9 / 16,
    containerStyle: { aspectRatio: '9 / 16' }
  },
  '1:1': {
    ratio: '1:1',
    label: 'Square (1:1)',
    cssClass: 'aspect-square',
    fraction: 1,
    containerStyle: { aspectRatio: '1 / 1' }
  },
  '4:3': {
    ratio: '4:3',
    label: 'Standard (4:3)',
    cssClass: 'aspect-[4/3]',
    fraction: 4 / 3,
    containerStyle: { aspectRatio: '4 / 3' }
  },
  '3:4': {
    ratio: '3:4',
    label: 'Vertical (3:4)',
    cssClass: 'aspect-[3/4]',
    fraction: 3 / 4,
    containerStyle: { aspectRatio: '3 / 4' }
  }
};

/**
 * Detects the intended aspect ratio from the user's prompt text.
 * Defaults to 16:9 when no explicit or contextual format is specified.
 */
export function detectAspectRatio(prompt: string): AspectRatioInfo {
  if (!prompt || typeof prompt !== 'string') {
    return ASPECT_RATIO_CONFIGS['16:9'];
  }

  const text = prompt.toLowerCase();

  // 1. Explicit ratio patterns
  if (text.includes('16:9') || text.includes('16/9') || text.includes('16 x 9') || text.includes('16x9')) {
    return ASPECT_RATIO_CONFIGS['16:9'];
  }
  if (text.includes('9:16') || text.includes('9/16') || text.includes('9 x 16') || text.includes('9x16')) {
    return ASPECT_RATIO_CONFIGS['9:16'];
  }
  if (text.includes('1:1') || text.includes('1/1') || text.includes('1 x 1') || text.includes('1x1')) {
    return ASPECT_RATIO_CONFIGS['1:1'];
  }
  if (text.includes('4:3') || text.includes('4/3') || text.includes('4 x 3') || text.includes('4x3')) {
    return ASPECT_RATIO_CONFIGS['4:3'];
  }
  if (text.includes('3:4') || text.includes('3/4') || text.includes('3 x 4') || text.includes('3x4')) {
    return ASPECT_RATIO_CONFIGS['3:4'];
  }

  // 2. Vertical / 9:16 descriptions (Stories, Reels, Shorts, Mobile Wallpapers)
  const verticalKeywords = [
    'vertical', 'portrait mode', 'story', 'stories', 'reel', 'reels', 
    'tiktok', 'shorts', 'youtube shorts', 'phone wallpaper', 'mobile wallpaper',
    'lock screen', 'smartphone wallpaper', 'status', 'snapchat'
  ];
  if (verticalKeywords.some(kw => text.includes(kw))) {
    return ASPECT_RATIO_CONFIGS['9:16'];
  }

  // 3. Square / 1:1 descriptions (Avatars, Logos, Profile pictures, Square Posts)
  const squareKeywords = [
    'square', 'profile picture', 'profile photo', 'pfp', 'avatar',
    'app icon', 'icon', 'logo', 'instagram post', 'square post', 
    'square artwork', 'badge', 'album cover', 'cd cover', 'feed post'
  ];
  if (squareKeywords.some(kw => text.includes(kw))) {
    return ASPECT_RATIO_CONFIGS['1:1'];
  }

  // 4. Portrait 3:4 descriptions
  if (text.includes('portrait photo') || text.includes('vertical portrait') || text.includes('poster')) {
    return ASPECT_RATIO_CONFIGS['3:4'];
  }

  // 5. Landscape / 16:9 descriptions (YouTube Thumbnail, Banners, Wallpapers, Wide)
  const landscapeKeywords = [
    'landscape', 'horizontal', 'youtube thumbnail', 'thumbnail', 
    'youtube banner', 'channel banner', 'banner', 'desktop wallpaper', 
    'pc wallpaper', 'wide', 'widescreen', 'cinematic', 'panorama', 
    'cover photo', 'twitter banner', 'x banner', 'header'
  ];
  if (landscapeKeywords.some(kw => text.includes(kw))) {
    return ASPECT_RATIO_CONFIGS['16:9'];
  }

  // 6. Generic "portrait" alone -> default to vertical portrait 9:16
  if (text.includes('portrait')) {
    return ASPECT_RATIO_CONFIGS['9:16'];
  }

  // Default to 16:9 landscape per prompt specification
  return ASPECT_RATIO_CONFIGS['16:9'];
}
