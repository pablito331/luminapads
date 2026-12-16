import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import appConfig from '../../app.json';

const RELEASE_API_URL = 'https://api.github.com/repos/pablito331/luminapads/releases/latest';
const RELEASE_ASSET_NAME = 'Lumina-Pads-android.apk';
const FLAG_GRANT_READ_URI_PERMISSION = 1;

export const CURRENT_APP_VERSION = appConfig.expo.version;

export interface AppUpdate {
  version: string;
  releaseNotes: string;
  apkUrl: string;
}

export type AppUpdateCheckResult =
  | { kind: 'update'; update: AppUpdate }
  | { kind: 'current' }
  | { kind: 'no-release' };

interface GitHubRelease {
  tag_name: string;
  body?: string | null;
  assets: { name: string; browser_download_url: string }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseVersion(version: string): number[] {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`Versão inválida no release do GitHub: ${version}`);
  return match.slice(1).map(Number);
}

function isNewerVersion(candidate: string, current: string): boolean {
  const candidateParts = parseVersion(candidate);
  const currentParts = parseVersion(current);

  for (let index = 0; index < candidateParts.length; index += 1) {
    if (candidateParts[index] !== currentParts[index]) {
      return candidateParts[index] > currentParts[index];
    }
  }
  return false;
}

function isGitHubRelease(value: unknown): value is GitHubRelease {
  return (
    isRecord(value) &&
    typeof value.tag_name === 'string' &&
    (value.body === undefined || value.body === null || typeof value.body === 'string') &&
    Array.isArray(value.assets) &&
    value.assets.every(
      (asset: unknown) =>
        isRecord(asset) &&
        typeof asset.name === 'string' &&
        typeof asset.browser_download_url === 'string'
    )
  );
}

function isGitHubApkUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === 'github.com' &&
      url.pathname.includes('/releases/download/') &&
      url.pathname.toLowerCase().endsWith('.apk')
    );
  } catch {
    return false;
  }
}

export async function checkForAppUpdate(): Promise<AppUpdateCheckResult> {
  const response = await fetch(RELEASE_API_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  if (response.status === 404) return { kind: 'no-release' };
  if (!response.ok) {
    throw new Error(`GitHub respondeu com erro HTTP ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (!isGitHubRelease(payload)) {
    throw new Error('O release do GitHub veio em um formato inesperado.');
  }

  const version = payload.tag_name.replace(/^v/, '');
  if (!isNewerVersion(version, CURRENT_APP_VERSION)) return { kind: 'current' };

  const apk = payload.assets.find((asset) => asset.name === RELEASE_ASSET_NAME);
  if (!apk || !isGitHubApkUrl(apk.browser_download_url)) {
    throw new Error(`O release ${payload.tag_name} não contém um APK válido.`);
  }

  return {
    kind: 'update',
    update: {
      version,
      releaseNotes: payload.body?.trim() ?? '',
      apkUrl: apk.browser_download_url,
    },
  };
}

export async function downloadAndInstallAppUpdate(update: AppUpdate): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('A instalação de atualizações APK está disponível somente no Android.');
  }
  if (!isGitHubApkUrl(update.apkUrl)) {
    throw new Error('O link do APK não é um endereço válido do GitHub Releases.');
  }

  const cacheDirectory = FileSystem.cacheDirectory;
  if (!cacheDirectory) throw new Error('O armazenamento temporário não está disponível.');

  const destination = `${cacheDirectory}Lumina-Pads-${update.version}.apk`;
  await FileSystem.deleteAsync(destination, { idempotent: true });

  const download = await FileSystem.downloadAsync(update.apkUrl, destination, {
    headers: { Accept: 'application/octet-stream' },
  });
  if (download.status < 200 || download.status >= 300) {
    throw new Error(`O download do APK falhou (HTTP ${download.status}).`);
  }

  const info = await FileSystem.getInfoAsync(download.uri);
  if (!info.exists || !info.size) throw new Error('O APK baixado está vazio ou indisponível.');

  const contentUri = await FileSystem.getContentUriAsync(download.uri);
  const IntentLauncher = await import('expo-intent-launcher');
  await IntentLauncher.startActivityAsync('android.intent.action.INSTALL_PACKAGE', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: FLAG_GRANT_READ_URI_PERMISSION,
  });
}
