import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { readStoredMediaBuffer, storeGeneratedVideoBuffer } from './videoAssetStore.ts';
import type {
  VideoAspectRatio,
  VideoCompositionClipInput,
  VideoResolution
} from '../../types/video.ts';

const execFileAsync = promisify(execFile);

const FFMPEG_BIN = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
const FFPROBE_BIN = fs.existsSync('/usr/bin/ffprobe') ? '/usr/bin/ffprobe' : 'ffprobe';

function makeEven(n: number): number {
  const rounded = Math.max(64, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

export function getResolutionDimensions(
  aspectRatio: VideoAspectRatio,
  resolution: VideoResolution = '1080p'
): { width: number; height: number } {
  const shortSideMap: Record<VideoResolution, number> = {
    '120p': 120,
    '360p': 360,
    '420p': 420,
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '4k': 2160,
    '6k': 3456,
    '8k': 4320
  };
  const s = shortSideMap[resolution] || 1080;

  switch (aspectRatio) {
    case '9:16':
      return { width: makeEven(s), height: makeEven((s * 16) / 9) };
    case '1:1':
      return { width: makeEven(s), height: makeEven(s) };
    case '4:3':
      return { width: makeEven((s * 4) / 3), height: makeEven(s) };
    case '3:4':
      return { width: makeEven(s), height: makeEven((s * 4) / 3) };
    case '16:9':
    default:
      return { width: makeEven((s * 16) / 9), height: makeEven(s) };
  }
}

export async function probeVideoStream(filePath: string): Promise<{
  hasAudio: boolean;
  durationSec: number;
  width: number;
  height: number;
}> {
  try {
    const { stdout } = await execFileAsync(FFPROBE_BIN, [
      '-v', 'error',
      '-show_entries', 'stream=codec_type,width,height:format=duration',
      '-of', 'json',
      filePath
    ], { timeout: 15000 });
    const parsed = JSON.parse(stdout || '{}');
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const hasAudio = streams.some((s: any) => s.codec_type === 'audio');
    const videoStream = streams.find((s: any) => s.codec_type === 'video') || {};
    const durationSec = Number(parsed?.format?.duration || 0) || 0;
    return {
      hasAudio,
      durationSec,
      width: Number(videoStream.width || 0) || 0,
      height: Number(videoStream.height || 0) || 0
    };
  } catch {
    return { hasAudio: false, durationSec: 0, width: 0, height: 0 };
  }
}

/**
 * Applies genuine FFmpeg resolution scaling & optional aspect-preserving fit
 * for single clips when requested output quality differs from native generation size.
 */
export async function scaleClipToTargetResolution(params: {
  mediaUrl: string;
  aspectRatio: VideoAspectRatio;
  targetResolution: VideoResolution;
  nativeResolution: VideoResolution;
}): Promise<{
  mediaUrl: string;
  width: number;
  height: number;
  wasUpscaled: boolean;
}> {
  const stored = readStoredMediaBuffer(params.mediaUrl);
  if (!stored || !fs.existsSync(stored.filePath)) {
    throw new Error('Generated video clip missing for resolution processing.');
  }

  const probe = await probeVideoStream(stored.filePath);
  const { width, height } = getResolutionDimensions(params.aspectRatio, params.targetResolution);

  const resRank: Record<VideoResolution, number> = {
    '120p': 1, '360p': 2, '420p': 3, '480p': 4, '720p': 5, '1080p': 6, '4k': 7, '6k': 8, '8k': 9
  };
  const wasUpscaled = (resRank[params.targetResolution] || 6) > (resRank[params.nativeResolution] || 6);

  // Skip re-encode if exact match already achieved
  if (probe.width === width && probe.height === height) {
    return { mediaUrl: params.mediaUrl, width, height, wasUpscaled: false };
  }

  const tempWorkDir = `/tmp/bbox-scale-${crypto.randomBytes(6).toString('hex')}`;
  fs.mkdirSync(tempWorkDir, { recursive: true });
  const outputPath = path.join(tempWorkDir, 'scaled.mp4');

  try {
    const vf = `scale=${width}:${height}:flags=lanczos:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p`;
    const args = [
      '-y',
      '-i', stored.filePath,
      '-vf', vf,
      '-c:v', 'libx264',
      '-preset', params.targetResolution === '8k' || params.targetResolution === '6k' ? 'ultrafast' : 'veryfast',
      '-crf', '21',
      ...(probe.hasAudio ? ['-c:a', 'aac', '-b:a', '128k'] : ['-an']),
      '-movflags', '+faststart',
      outputPath
    ];

    await execFileAsync(FFMPEG_BIN, args, { timeout: 240_000 });
    const outBuffer = fs.readFileSync(outputPath);
    const saved = storeGeneratedVideoBuffer(outBuffer, 'video/mp4', 'vscaled');
    const verified = await probeVideoStream(saved.filePath);

    return {
      mediaUrl: saved.mediaUrl,
      width: verified.width || width,
      height: verified.height || height,
      wasUpscaled
    };
  } finally {
    try { fs.rmSync(tempWorkDir, { recursive: true, force: true }); } catch {}
  }
}

/**
 * Stitches one or more real, already-generated video clips into one seamless MP4 output
 * using FFmpeg filter_complex with optional trim bounds, target resolution scaling,
 * crossfade/fade transition, and optional background audio track mixing.
 */
export async function composeMultiClipVideo(params: {
  clipMediaUrls?: string[];
  clips?: VideoCompositionClipInput[];
  aspectRatio: VideoAspectRatio;
  targetResolution?: VideoResolution;
  transition?: 'none' | 'fade';
  audioMediaUrl?: string;
}): Promise<{
  finalVideoUrl: string;
  mediaId: string;
  totalDurationSec: number;
  width: number;
  height: number;
}> {
  const normalizedClips: VideoCompositionClipInput[] =
    params.clips && params.clips.length > 0
      ? params.clips.filter(c => Boolean(c.url))
      : (params.clipMediaUrls || []).filter(Boolean).map(url => ({ url }));

  if (normalizedClips.length === 0) {
    throw new Error('No completed video clips were provided for composition.');
  }

  const resolvedFiles: Array<{
    filePath: string;
    hasAudio: boolean;
    durationSec: number;
    trimStartSec?: number;
    trimEndSec?: number;
  }> = [];

  for (const clip of normalizedClips) {
    const stored = readStoredMediaBuffer(clip.url);
    if (!stored || !fs.existsSync(stored.filePath) || stored.buffer.length < 512) {
      throw new Error(`Clip file is missing or incomplete (${clip.url}). Cannot assemble partial clip stream.`);
    }
    const probe = await probeVideoStream(stored.filePath);
    resolvedFiles.push({
      filePath: stored.filePath,
      hasAudio: probe.hasAudio,
      durationSec: probe.durationSec,
      trimStartSec: clip.trimStartSec,
      trimEndSec: clip.trimEndSec
    });
  }

  let audioFilePath: string | null = null;
  if (params.audioMediaUrl) {
    const storedAudio = readStoredMediaBuffer(params.audioMediaUrl);
    if (storedAudio && fs.existsSync(storedAudio.filePath)) {
      audioFilePath = storedAudio.filePath;
    }
  }

  const needsTrim = resolvedFiles.some(f => typeof f.trimStartSec === 'number' || typeof f.trimEndSec === 'number');
  if (resolvedFiles.length === 1 && !needsTrim && !audioFilePath && !params.targetResolution && params.transition !== 'fade') {
    const buf = fs.readFileSync(resolvedFiles[0].filePath);
    const saved = storeGeneratedVideoBuffer(buf, 'video/mp4', 'vfinal');
    const probed = await probeVideoStream(saved.filePath);
    return {
      finalVideoUrl: saved.mediaUrl,
      mediaId: saved.mediaId,
      totalDurationSec: probed.durationSec || resolvedFiles[0].durationSec,
      width: probed.width,
      height: probed.height
    };
  }

  const tempWorkDir = `/tmp/bbox-compose-${crypto.randomBytes(6).toString('hex')}`;
  fs.mkdirSync(tempWorkDir, { recursive: true });
  const outputPath = path.join(tempWorkDir, 'assembled.mp4');

  try {
    const { width, height } = getResolutionDimensions(
      params.aspectRatio || '16:9',
      params.targetResolution || '1080p'
    );
    const includeEmbeddedAudio = !audioFilePath && resolvedFiles.every(f => f.hasAudio);

    const args: string[] = ['-y'];
    for (const file of resolvedFiles) {
      if (typeof file.trimStartSec === 'number' && file.trimStartSec > 0) {
        args.push('-ss', String(file.trimStartSec));
      }
      if (typeof file.trimEndSec === 'number' && file.trimEndSec > 0) {
        args.push('-to', String(file.trimEndSec));
      }
      args.push('-i', file.filePath);
    }

    if (audioFilePath) {
      args.push('-i', audioFilePath);
    }

    const filterParts: string[] = [];
    const concatInputs: string[] = [];
    resolvedFiles.forEach((_, idx) => {
      const fadeFilter = params.transition === 'fade' ? ',fade=t=in:st=0:d=0.35' : '';
      filterParts.push(
        `[${idx}:v]scale=${width}:${height}:flags=lanczos:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,format=yuv420p${fadeFilter}[v${idx}]`
      );
      if (includeEmbeddedAudio) {
        filterParts.push(`[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo[a${idx}]`);
        concatInputs.push(`[v${idx}][a${idx}]`);
      } else {
        concatInputs.push(`[v${idx}]`);
      }
    });

    filterParts.push(
      `${concatInputs.join('')}concat=n=${resolvedFiles.length}:v=1:a=${includeEmbeddedAudio ? 1 : 0}[outv]${includeEmbeddedAudio ? '[outa]' : ''}`
    );

    args.push('-filter_complex', filterParts.join(';'));
    args.push('-map', '[outv]');
    if (audioFilePath) {
      args.push('-map', `${resolvedFiles.length}:a:0`, '-c:a', 'aac', '-b:a', '128k', '-shortest');
    } else if (includeEmbeddedAudio) {
      args.push('-map', '[outa]', '-c:a', 'aac', '-b:a', '128k');
    } else {
      args.push('-an');
    }

    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-movflags', '+faststart', outputPath);

    await execFileAsync(FFMPEG_BIN, args, { timeout: 240_000 });

    const outBuffer = fs.readFileSync(outputPath);
    const saved = storeGeneratedVideoBuffer(outBuffer, 'video/mp4', 'vfinal');
    const probed = await probeVideoStream(saved.filePath);

    return {
      finalVideoUrl: saved.mediaUrl,
      mediaId: saved.mediaId,
      totalDurationSec: probed.durationSec || resolvedFiles.reduce((acc, f) => acc + f.durationSec, 0),
      width: probed.width || width,
      height: probed.height || height
    };
  } finally {
    try {
      fs.rmSync(tempWorkDir, { recursive: true, force: true });
    } catch {}
  }
}
