// Model lists of the Codex API card services in the state file (codex.modelCache); the behavior is ModelCacheBase's
// (src/modelCache.ts). DeepSeek offers its catalog models. No runtime vscode import.
import type { StateMemento } from '../fileState';
import { ModelCacheBase } from '../modelCache';
import { API_SERVICES, DEEPSEEK_MODELS, SERVICE_INFO, type ApiService } from './codexProvider';

export class ModelCache extends ModelCacheBase<ApiService> {
  constructor(state: StateMemento, now?: () => number) {
    super(state, {
      stateKey: 'codex.modelCache', services: API_SERVICES, info: (s) => SERVICE_INFO[s],
      fixedModels: (s) => (s === 'deepseek' ? DEEPSEEK_MODELS : undefined), listUrl: (s) => SERVICE_INFO[s].baseUrl!,
    }, now);
  }
}
