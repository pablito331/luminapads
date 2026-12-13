import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import JSZip from 'jszip';
import { RAW_TOKEN_TO_NOTE } from '../constants/notes';
import type {
  AudioClipItem,
  ImportedMidiPattern,
  ImportedTrackDraft,
  NoteId,
  PadKit,
  RemoteCatalogItem,
  SerializedCustomKit,
  TrackKey,
  TrackQuality,
} from '../types/audio';
import { parseMidiFile } from './midiParser';

const SUPPORTED_AUDIO_EXTS = ['.m4a', '.mp3', '.wav', '.aac', '.flac', '.ogg', '.caf'];

function hasAudioExt(name: string): boolean {
  const lower = name.toLowerCase();
  return SUPPORTED_AUDIO_EXTS.some((ext) => lower.endsWith(ext));
}

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '.m4a';
}

/**
 * Automatically detects musical note (C..B) and quality (major/minor/neutral)
 * from typical pad pack filenames such as:
 *   "Worship-Pad-Ab-Minor.mp3", "02-Asus-nebula-pad-es.mp3",
 *   "DS04-C#.mp3", "ChoirInTheSkies-F#.mp3", "Pad_Db_Maj.m4a", "Am.wav"
 */
export function parseTrackFilename(fileName: string): {
  note: NoteId | null;
  quality: TrackQuality;
} {
  const base = fileName.replace(/\.[^.]+$/, '');
  const lower = base.toLowerCase();

  let quality: TrackQuality = 'neutral';
  if (/(^|[_\-\s])(minor|min)($|[_\-\s])/.test(lower)) {
    quality = 'minor';
  } else if (/(^|[_\-\s])(major|maj)($|[_\-\s])/.test(lower)) {
    quality = 'major';
  }

  // Split by delimiters while keeping tokens like C#, Db, Asus, Cs
  const tokens = base
    .replace(/([A-Ga-g])(#|b)(?=[_\-\s]|$)/g, '$1$2')
    .split(/[^A-Za-z0-9#]+/)
    .filter(Boolean);

  for (const raw of tokens) {
    const upper = raw.toUpperCase();
    // Handle shorthand like "Cm" or "F#m"
    if (/^[A-G](#|B)?M$/.test(upper) && upper !== 'AM' && upper !== 'FM') {
      const notePart = upper.slice(0, -1);
      if (RAW_TOKEN_TO_NOTE[notePart]) {
        return { note: RAW_TOKEN_TO_NOTE[notePart], quality: 'minor' };
      }
    }
    if (RAW_TOKEN_TO_NOTE[upper]) {
      return { note: RAW_TOKEN_TO_NOTE[upper], quality };
    }
  }

  // Fallback: check trailing note pattern like DS01-A#
  const match = base.match(/(?:^|[_\-\s])([A-Ga-g](?:#|b|sus|sharp)?)(?:m)?$/i);
  if (match) {
    const key = match[1].toUpperCase();
    if (RAW_TOKEN_TO_NOTE[key]) {
      return { note: RAW_TOKEN_TO_NOTE[key], quality };
    }
  }

  return { note: null, quality };
}

export function getCustomKitsRoot(): Directory {
  const dir = new Directory(Paths.document, 'custom-kits');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function pickAudioFilesForKit(): Promise<{
  suggestedName: string;
  drafts: ImportedTrackDraft[];
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['audio/*', '*/*'],
    multiple: true,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const audioAssets = result.assets.filter((a) => hasAudioExt(a.name));
  if (audioAssets.length === 0) {
    throw new Error('Nenhum arquivo de áudio suportado (.mp3, .m4a, .wav, .flac, .aac) foi selecionado.');
  }

  const drafts: ImportedTrackDraft[] = audioAssets.map((a) => {
    const parsed = parseTrackFilename(a.name);
    return {
      sourceUri: a.uri,
      fileName: a.name,
      note: parsed.note,
      quality: parsed.quality,
      sizeBytes: a.size,
    };
  });

  const firstBase = audioAssets[0].name.replace(/\.[^.]+$/, '').split(/[-_]/)[0] || 'Novo Kit';
  return {
    suggestedName: firstBase.slice(0, 28),
    drafts,
  };
}

export async function pickZipForKit(): Promise<{
  suggestedName: string;
  drafts: ImportedTrackDraft[];
  zipBytes: Uint8Array;
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'application/x-zip-compressed', '*/*'],
    multiple: false,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (!asset.name.toLowerCase().endsWith('.zip')) {
    throw new Error('Selecione um arquivo .zip contendo os áudios do kit.');
  }

  const file = new File(asset.uri);
  const zipBytes = await file.bytes();
  return inspectZipBytes(zipBytes, asset.name.replace(/\.zip$/i, ''));
}

/**
 * Normalizes Google Drive share URLs ("drive.google.com/file/d/ID/view")
 * into direct download URLs ("drive.google.com/uc?export=download&id=ID").
 */
export function normalizeCloudUrl(rawUrl: string): string {
  const url = rawUrl.trim();
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) {
    return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
  }
  const openMatch = url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (openMatch) {
    return `https://drive.google.com/uc?export=download&id=${openMatch[1]}`;
  }
  return url;
}

export async function downloadZipForKit(url: string): Promise<{
  suggestedName: string;
  drafts: ImportedTrackDraft[];
  zipBytes: Uint8Array;
}> {
  const tmpDir = new Directory(Paths.cache, 'kit-downloads');
  if (!tmpDir.exists) {
    tmpDir.create({ intermediates: true, idempotent: true });
  }
  const resolvedUrl = normalizeCloudUrl(url);
  const target = new File(tmpDir, `kit-${Date.now()}.zip`);
  const downloaded = await File.downloadFileAsync(resolvedUrl, target, { idempotent: true });
  const zipBytes = await downloaded.bytes();
  try {
    downloaded.delete();
  } catch {
    // ignore cleanup failure
  }
  const rawName = resolvedUrl.split('/').pop()?.replace(/\.zip.*$/i, '') || 'Kit Online';
  return inspectZipBytes(zipBytes, decodeURIComponent(rawName));
}

export async function fetchRemoteCatalog(url: string): Promise<RemoteCatalogItem[]> {
  const resolved = normalizeCloudUrl(url);
  const res = await fetch(resolved);
  if (!res.ok) {
    throw new Error(`Falha ao acessar catálogo (${res.status})`);
  }
  const data = await res.json();
  const list = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(list)) {
    throw new Error('O JSON deve ser uma lista de itens ou { "items": [...] }.');
  }
  return list
    .filter((it) => it && typeof it.url === 'string' && typeof it.name === 'string')
    .map((it, idx) => ({
      id: String(it.id || `remote-${idx}`),
      name: String(it.name),
      subtitle: it.subtitle ? String(it.subtitle) : undefined,
      kind: it.kind === 'audio-clip' || it.kind === 'midi-loop' ? it.kind : 'pad-kit',
      url: normalizeCloudUrl(String(it.url)),
    }));
}

export async function pickMidiLoopFile(stepsPerBar = 16): Promise<ImportedMidiPattern | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['audio/midi', 'audio/x-midi', '*/*'],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  const file = new File(asset.uri);
  const bytes = await file.bytes();
  return parseMidiFile(bytes, asset.name, stepsPerBar);
}

export async function pickAudioClipItem(loop: boolean): Promise<AudioClipItem | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['audio/*', '*/*'],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  if (!hasAudioExt(asset.name)) {
    throw new Error('Selecione um arquivo de áudio (.mp3, .m4a, .wav, .flac).');
  }
  const clipsDir = new Directory(Paths.document, 'audio-clips');
  if (!clipsDir.exists) {
    clipsDir.create({ intermediates: true, idempotent: true });
  }
  const clipId = `clip-${Date.now()}`;
  const outFile = new File(clipsDir, `${clipId}${getExt(asset.name)}`);
  await new File(asset.uri).copy(outFile);
  return {
    id: clipId,
    name: asset.name.replace(/\.[^.]+$/, ''),
    uri: outFile.uri,
    loop,
    volume: 0.85,
  };
}

export function deleteAudioClipFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // ignore
  }
}

async function inspectZipBytes(
  zipBytes: Uint8Array,
  fallbackName: string
): Promise<{
  suggestedName: string;
  drafts: ImportedTrackDraft[];
  zipBytes: Uint8Array;
}> {
  const zip = await JSZip.loadAsync(zipBytes);
  const drafts: ImportedTrackDraft[] = [];
  let manifestName: string | undefined;

  for (const [entryPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const fileName = entryPath.split('/').pop() || entryPath;
    if (fileName.startsWith('.') || entryPath.includes('__MACOSX')) continue;

    if (fileName.toLowerCase() === 'kit.json') {
      try {
        const txt = await entry.async('string');
        const parsed = JSON.parse(txt);
        if (typeof parsed?.name === 'string' && parsed.name.trim()) {
          manifestName = parsed.name.trim();
        }
      } catch {
        // ignore invalid optional kit.json
      }
      continue;
    }

    if (!hasAudioExt(fileName)) continue;
    const parsed = parseTrackFilename(fileName);
    drafts.push({
      sourceUri: '',
      fileName,
      note: parsed.note,
      quality: parsed.quality,
      zipEntryPath: entryPath,
    });
  }

  if (drafts.length === 0) {
    throw new Error('O arquivo ZIP não contém arquivos de áudio compatíveis (.m4a, .mp3, .wav, .flac).');
  }

  return {
    suggestedName: (manifestName || fallbackName).slice(0, 32),
    drafts,
    zipBytes,
  };
}

export async function finalizeCustomKitImport(params: {
  name: string;
  category: string;
  accentColor: string;
  drafts: ImportedTrackDraft[];
  zipBytes?: Uint8Array;
}): Promise<SerializedCustomKit> {
  const { name, category, accentColor, drafts, zipBytes } = params;
  const kitId = `custom-${Date.now()}`;
  const kitDir = new Directory(getCustomKitsRoot(), kitId);
  kitDir.create({ intermediates: true, idempotent: true });

  const zip = zipBytes ? await JSZip.loadAsync(zipBytes) : null;
  const tracks: SerializedCustomKit['tracks'] = {};
  let hasMinor = false;

  for (const draft of drafts) {
    if (!draft.note) continue;
    const ext = getExt(draft.fileName);
    const outName = `${draft.note}_${draft.quality}${ext}`;
    const outFile = new File(kitDir, outName);

    if (zip && draft.zipEntryPath) {
      const entry = zip.file(draft.zipEntryPath);
      if (!entry) continue;
      const bytes = await entry.async('uint8array');
      outFile.create({ overwrite: true });
      await outFile.write(bytes);
    } else if (draft.sourceUri) {
      const srcFile = new File(draft.sourceUri);
      await srcFile.copy(outFile);
    } else {
      continue;
    }

    if (draft.quality === 'minor') hasMinor = true;
    const key: TrackKey = `${draft.note}_${draft.quality}`;
    tracks[key] = {
      uri: outFile.uri,
      durationSec: 40,
      sizeBytes: outFile.size || draft.sizeBytes,
    };
  }

  const count = Object.keys(tracks).length;
  if (count === 0) {
    try {
      kitDir.delete();
    } catch {
      // ignore
    }
    throw new Error('Associe pelo menos um áudio a uma nota musical (C..B) antes de salvar.');
  }

  return {
    id: kitId,
    name: name.trim() || 'Kit Importado',
    subtitle: `${count} ${count === 1 ? 'Tom' : 'Tons'} • Importado`,
    category: category.trim() || 'Custom',
    description: `Kit importado pelo usuário com ${count} arquivo(s) de áudio.`,
    accentColor,
    supportsMinor: hasMinor,
    tracks,
  };
}

export function hydrateCustomKit(raw: SerializedCustomKit): PadKit {
  const tracks: PadKit['tracks'] = {};
  for (const [k, v] of Object.entries(raw.tracks)) {
    if (!v) continue;
    tracks[k as TrackKey] = {
      asset: { uri: v.uri },
      uri: v.uri,
      durationSec: v.durationSec,
      sizeBytes: v.sizeBytes,
    };
  }
  return {
    id: raw.id,
    name: raw.name,
    subtitle: raw.subtitle,
    category: raw.category,
    description: raw.description,
    accentColor: raw.accentColor,
    supportsMinor: raw.supportsMinor,
    isBuiltIn: false,
    tracks,
  };
}

export function deleteCustomKitFiles(kitId: string): void {
  try {
    const dir = new Directory(getCustomKitsRoot(), kitId);
    if (dir.exists) {
      dir.delete();
    }
  } catch (err) {
    console.warn('[kitImporter] Failed to delete kit folder:', err);
  }
}
