// What the Claude and the Codex API cards share: the error codes of a card's configuration and the endpoint check. No
// runtime vscode import and no network calls.
import { t } from './i18n';

export type ProviderErrorCode = 'marker' | 'unmanaged' | 'file' | 'format' | 'model' | 'key' | 'url' | 'catalog' | 'changed' | 'exists' | 'write';
export class ProviderConfigError extends Error {
  constructor(readonly code: ProviderErrorCode) {
    super(t(`codex.provider.error.${code}`));
    this.name = 'ProviderConfigError';
  }
}

/** An https endpoint, or http on this machine only (local servers), without credentials, query or fragment; the key
 *  is sent to it, so a plain-http remote host or a userinfo part is refused. */
export function checkBaseUrl(value: string | undefined): string {
  let url: URL;
  try { url = new URL(value ?? ''); } catch { throw new ProviderConfigError('url'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  // The raw text too: an empty query or fragment ("…/v1?") parses to empty search/hash but would still be written
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) || url.username || url.password || /[?#\s\x00-\x1f\x7f]/u.test(value!)) {
    throw new ProviderConfigError('url');
  }
  return value!;
}
