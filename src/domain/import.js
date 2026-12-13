// Device import pipeline: read metadata (ID3), probe duration, store the file
// (IndexedDB here; an upload to the user's Telegram cloud in the real app) and
// add the songs to the library / a playlist.

import { parseID3, parseFileName } from '../audio/id3.js';
import { putBlob, rememberUrl } from '../core/idb.js';
import { uid } from '../core/random.js';

function probeDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(value) ? value : 0);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = url;
    setTimeout(() => done(0), 8000);
  });
}

async function averageHue(blob) {
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = 12;
    canvas.height = 12;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, 12, 12);
    const { data } = ctx.getImageData(0, 0, 12, 12);
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    const n = data.length / 4;
    [r, g, b] = [r / n / 255, g / n / 255, b / n / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === min) return 220;
    const d = max - min;
    let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round(h * 60);
  } catch {
    return 220;
  }
}

export const ACCEPTED_AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i;

export async function readAudioFile(file) {
  const head = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
  const tags = parseID3(head) || {};
  const fromName = parseFileName(file.name);
  const duration = await probeDuration(file);
  const picture = tags.picture?.data?.length ? new Blob([tags.picture.data], { type: tags.picture.mime }) : null;
  return {
    title: tags.title || fromName.title,
    artist: tags.artist || fromName.artist || 'Unknown artist',
    album: tags.album || null,
    year: tags.year || null,
    duration,
    picture,
    size: file.size,
    mime: file.type || 'audio/mpeg',
    name: file.name,
    blob: file,
  };
}

/**
 * Import files picked from the device. `onProgress(done, total, fraction)` drives
 * the upload bulletin. Returns the new track ids.
 */
export async function importFiles(files, { actions, playlistId = null, onProgress } = {}) {
  const list = [...files].filter((f) => f.type.startsWith('audio/') || ACCEPTED_AUDIO.test(f.name));
  if (!list.length) return [];
  const records = [];
  let done = 0;
  for (const file of list) {
    const info = await readAudioFile(file);
    const id = uid('t');
    const fileKey = `file:${id}`;
    await putBlob(fileKey, info.blob).catch(() => null);
    rememberUrl(fileKey, info.blob);
    let art = null;
    if (info.picture) {
      const artKey = `art:${id}`;
      await putBlob(artKey, info.picture).catch(() => null);
      rememberUrl(artKey, info.picture);
      const hue = await averageHue(info.picture);
      art = { style: 'image', key: artKey, seed: id, hues: [hue, (hue + 40) % 360] };
    }
    // Simulated upload to the user's cloud so the song syncs across devices.
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => setTimeout(r, 90 + Math.min(260, info.size / 80_000)));
      onProgress?.(done, list.length, (done + i / steps) / list.length);
    }
    records.push({ id, fileKey, art, ...info });
    done += 1;
  }
  return actions.importDeviceTracks(records, { playlistId });
}
