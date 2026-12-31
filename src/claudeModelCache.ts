// Model lists of the Claude API card services in the state file (claude.modelCache); the behavior is ModelCacheBase's
// (src/modelCache.ts). DeepSeek offers its fixed list. No runtime vscode import.
import type { StateMemento } from './fileState';
import { CLAUDE_API_SERVICES, CLAUDE_SERVICE_INFO, claudeModelsUrl, type ClaudeApiService } from './claudeProvider';
import { ModelCacheBase } from './modelCache';

export const CLAUDE_MODEL_CACHE_KEY = 'claude.modelCache';

export class ClaudeModelCache extends ModelCacheBase<ClaudeApiService> {
  constructor(state: StateMemento, now?: () => number) {
    super(state, {
      stateKey: CLAUDE_MODEL_CACHE_KEY, services: CLAUDE_API_SERVICES, info: (s) => CLAUDE_SERVICE_INFO[s],
      fixedModels: (s) => CLAUDE_SERVICE_INFO[s].models, listUrl: (s) => claudeModelsUrl(s, CLAUDE_SERVICE_INFO[s].baseUrl!),
    }, now);
  }
}
