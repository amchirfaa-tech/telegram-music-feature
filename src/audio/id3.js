// Minimal ID3v2.2/2.3/2.4 reader: title, artist, album, year and cover art.
// Enough to import real MP3s from the phone with proper metadata.

const TEXT_FRAMES = {
  TIT2: 'title', TT2: 'title',
  TPE1: 'artist', TP1: 'artist',
  TALB: 'album', TAL: 'album',
  TYER: 'year', TYE: 'year', TDRC: 'year',
};

const syncsafe = (b, i) => ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u24 = (b, i) => (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];

function decode(bytes, encoding) {
  try {
    switch (encoding) {
      case 1: {
        if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
        if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
        return new TextDecoder('utf-16le').decode(bytes);
      }
      case 2:
        return new TextDecoder('utf-16be').decode(bytes);
      case 3:
        return new TextDecoder('utf-8').decode(bytes);
      default: {
        let s = '';
        for (const c of bytes) s += String.fromCharCode(c);
        return s;
      }
    }
  } catch {
    return '';
  }
}

const clean = (s) => s.replace(/\u0000+$/g, '').split('\u0000')[0].trim();

function textFrame(data) {
  return clean(decode(data.subarray(1), data[0]));
}

/** Index just past a null terminator for the given text encoding. */
function skipString(data, start, encoding) {
  const wide = encoding === 1 || encoding === 2;
  let i = start;
  if (wide) {
    while (i + 1 < data.length && !(data[i] === 0 && data[i + 1] === 0)) i += 2;
    return i + 2;
  }
  while (i < data.length && data[i] !== 0) i++;
  return i + 1;
}

function pictureFrame(data, v22) {
  const encoding = data[0];
  let i = 1;
  let mime;
  if (v22) {
    const fmt = String.fromCharCode(data[1], data[2], data[3]).toUpperCase();
    mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
    i = 4;
  } else {
    const end = skipString(data, 1, 0);
    mime = decode(data.subarray(1, end - 1), 0) || 'image/jpeg';
    if (!mime.includes('/')) mime = `image/${mime.toLowerCase() === 'png' ? 'png' : 'jpeg'}`;
    i = end;
  }
  i += 1; // picture type
  i = skipString(data, i, encoding);
  if (i >= data.length) return null;
  return { mime, data: data.slice(i) };
}

export function parseID3(buffer) {
  const b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null;
  const version = b[3];
  if (version < 2 || version > 4) return null;
  const flags = b[5];
  const end = Math.min(b.length, 10 + syncsafe(b, 6));
  let pos = 10;
  if (flags & 0x40 && version >= 3) pos += version === 4 ? syncsafe(b, pos) : u32(b, pos) + 4;
  const v22 = version === 2;
  const headerSize = v22 ? 6 : 10;
  const out = {};
  while (pos + headerSize <= end) {
    const id = String.fromCharCode(...b.subarray(pos, pos + (v22 ? 3 : 4)));
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    const size = v22 ? u24(b, pos + 3) : version === 4 ? syncsafe(b, pos + 4) : u32(b, pos + 4);
    const start = pos + headerSize;
    const stop = start + size;
    if (size <= 0 || stop > end) break;
    const data = b.subarray(start, stop);
    if (TEXT_FRAMES[id] && !out[TEXT_FRAMES[id]]) {
      const value = textFrame(data);
      if (value) out[TEXT_FRAMES[id]] = TEXT_FRAMES[id] === 'year' ? value.slice(0, 4) : value;
    } else if ((id === 'APIC' || id === 'PIC') && !out.picture) {
      out.picture = pictureFrame(data, v22);
    }
    pos = stop;
  }
  return out;
}

/** "03 - Artist - Title.mp3" → { artist, title } */
export function parseFileName(name) {
  const base = String(name).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').trim();
  const withoutNumber = base.replace(/^\d{1,3}\s*[-.)]\s*/, '');
  const parts = withoutNumber.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
  return { artist: null, title: withoutNumber || base || 'Untitled' };
}
