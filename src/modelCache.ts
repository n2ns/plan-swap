// Model lists of one vendor's API card services, kept in the state file so the card forms offer them at once: services
// whose list needs no key (publicModels) are refreshed in the background after activation, and a list a form loaded
// with a key is stored for its service. A service with a fixed list offers that one; custom endpoints are never cached
// (their list belongs to one address). Each vendor instantiates it with its own key and services
// (src/claudeModelCache.ts, src/codex/modelCache.ts). No runtime vscode import.
import type { StateMemento } from './fileState';
import { fetchModels } from './providerModels';

// A cloud list is refetched after a day; a local server's list on every activation (models come and go there)
const PUBLIC_MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface Entry { models: string[]; fetchedAt: number }

export interface ModelCacheConfig<S extends string> {
  /** Memento key of the lists by service */
  stateKey: string;
  services: readonly S[];
  info(service: S): { keyRequired: boolean; publicModels?: boolean };
  /** The fixed list of a service that has one; it is offered instead of a cached list and never requested */
  fixedModels(service: S): readonly string[] | undefined;
  /** The preset address fetchModels asks for a publicModels service */
  listUrl(service: S): string;
}

export class ModelCacheBase<S extends string> {
  constructor(private readonly state: StateMemento, private readonly config: ModelCacheConfig<S>, private readonly now = (): number => Date.now()) {}

  /** The list to offer for a service: its fixed models, else the cached list (none for custom endpoints) */
  get(service: S): string[] | undefined {
    const fixed = this.config.fixedModels(service);
    if (fixed) return [...fixed];
    return service === 'custom' ? undefined : this.entry(service)?.models;
  }

  async set(service: S, models: string[]): Promise<void> {
    if (this.config.fixedModels(service) || service === 'custom' || !models.length) return;
    await this.state.updateWith<unknown>(this.config.stateKey, (value) => ({
      ...(typeof value === 'object' && value !== null ? value : {}), [service]: { models, fetchedAt: this.now() } satisfies Entry,
    }));
  }

  /** Background refresh of the services whose list needs no key; failures are skipped. Resolves to whether a list changed */
  async refreshPublic(fetch: typeof fetchModels = fetchModels): Promise<boolean> {
    let changed = false;
    await Promise.all(this.config.services.filter((s) => this.config.info(s).publicModels).map(async (service) => {
      const { keyRequired } = this.config.info(service);
      const cached = this.entry(service);
      const maxAge = keyRequired ? PUBLIC_MAX_AGE_MS : 0;
      if (cached && this.now() - cached.fetchedAt < maxAge) return;
      try {
        const models = await fetch(this.config.listUrl(service), '', keyRequired ? 15_000 : 3_000);
        if (JSON.stringify(models) !== JSON.stringify(cached?.models)) changed = true;
        await this.set(service, models);
      } catch { /* offline or the local server is not running: keep what is cached */ }
    }));
    return changed;
  }

  private entry(service: S): Entry | undefined {
    const value = (this.state.get<Record<string, unknown>>(this.config.stateKey) ?? {})[service] as Partial<Entry> | undefined;
    return Array.isArray(value?.models) && typeof value?.fetchedAt === 'number' && value.models.every((m) => typeof m === 'string')
      ? { models: value.models as string[], fetchedAt: value.fetchedAt } : undefined;
  }
}
