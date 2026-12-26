// Message protocol between the extension and the sidebar webview (shared by both sides; imports no runtime modules).
// Both sides type-check against these unions; the host additionally validates every incoming message at runtime
// (accountsPanel.checkMessage) and re-resolves each `dir` against its own rows before acting on it.
import type { Locale } from './i18n';

export type AccountKind = 'default' | 'named' | 'external';
export type PanelMode = 'claude' | 'codex';
// Every sidebar tab: the two account vendors plus the Antigravity CLI (agy) tab
export type TabMode = PanelMode | 'agy';
// Setting planswap.usageDisplay: usage bars and percentages show what is left (the default) or what is used
export type UsageDisplay = 'remaining' | 'used';
// openCodexWslSetting: the Settings UI at the Codex extension's run-in-WSL setting (the banner's button); agySignIn: an
// integrated terminal running agy, where the user signs in another Google account (agy tab only)
export const TOOL_IDS = ['openGlobalMd', 'openSettings', 'reloadWindow', 'restartExtHost', 'cliVersions', 'sync', 'updateCli', 'openHelp', 'openStar', 'refreshUsage', 'refreshAllUsage', 'openCodexWslSetting', 'agySignIn'] as const;
export type ToolId = typeof TOOL_IDS[number];

export interface AccountView {
  kind: AccountKind;
  // Internal name (default / name derived from the directory / EXTERNAL_NAME sentinel), for logic only
  name: string;
  // Display name: the alias (equals name when not set; localized for the external row)
  label: string;
  // Absolute path; the row's identifier in messages
  dir: string;
  // For display, home directory replaced with ~
  dirLabel: string;
  email?: string;
  // For display, formatted plan type (e.g. "Ultra", "Plus", "API key")
  plan?: string;
  loggedIn: boolean;
  // Saved agy copies: the live account has not yet been identified safely.
  removeBlocked?: boolean;
  // API cards (Codex and Claude): configuration status only, never a credential or a live connectivity/model
  // observation: the service label ("DeepSeek API", "OpenRouter API", or the localized custom label), the service id
  // (ApiServiceView.id), the endpoint and its host (non-DeepSeek cards) and whether a key is saved, for the edit form
  provider?: string;
  providerService?: string;
  providerModel?: string;
  providerBaseUrl?: string;
  providerHost?: string;
  providerHasKey?: boolean;
  providerConfigured?: boolean;
  providerError?: string;
  // Codex on macOS only: the account keeps its sign-in outside auth.json (cli_auth_credentials_store other than file),
  // so email, plan and sign-in state are unknown; this localized note replaces them (loggedIn is then true, so the row
  // offers its terminal, not a sign-in)
  signInNote?: string;
  // Claude only: confirmed subscription rejection and an in-flight availability probe.
  subscriptionUnavailable?: boolean;
  subscriptionChecking?: boolean;
  // True when the row's usage limits can be queried: Claude, a subscription sign-in; Codex, a ChatGPT sign-in outside WSL-run Codex (not API key)
  usageEligible?: boolean;
  isCurrent: boolean;
  // Codex only: selected for the next editor/server start; independent of the effective account
  isSelected?: boolean;
  // Named rows only: true = shared with the default account (links), false = independent; undefined for default / external
  shared?: boolean;
  // A historical observation, never a live quota or a prediction after a reset. Codex: the last query result; Claude:
  // the usage cache in the account's own info file. scope names a model-specific limit (e.g. "Fable"), Claude only;
  // limitReached: the service reported the limit as reached (Codex only; the windows may still be below 100%); read by
  // the host's recommend() only, the Webview does not show it
  usage?: { windows: Array<{ usedPercent: number; windowMinutes?: number; resetsAt?: number; scope?: string }>; checkedAt: number; limitReached?: boolean };
  // Registered rows only: true when the user excluded the account from recommendations (src/recommend.ts)
  recommendExcluded?: boolean;
}

// Editor connection context from vscode.env.remoteName: undefined → local (including WSLg desktop), 'wsl' → wsl,
// anything else → remote
export type EditorContext = 'local' | 'wsl' | 'remote';
// How a new Codex selection takes effect in this window; auto = false means the action only shows instructions;
// userEnv: native Windows, where the selection is the per-user CODEX_HOME variable instead of rc-file blocks;
// shellFile: macOS, where the block goes into the login shell's startup file
export interface RestartInfo { context: EditorContext; auto: boolean; userEnv?: boolean; shellFile?: boolean }

export interface TabState {
  // Hidden tabs keep their forms across installation changes.
  hidden?: boolean;
  // Saved agy accounts remain manageable without running the CLI.
  cliMissing?: boolean;
  // false when codex is not enabled (always true for claude)
  enabled: boolean;
  accounts: AccountView[];
  // claude only: set when this window switched accounts but has not reloaded yet (shows a banner); value is the display name
  switchedTo?: string;
  // codex only: set when the state file points to a directory other than this window's effective one (shows "X selected, takes effect after server restart"); value is the display name
  pendingDir?: string;
  // codex only: restart context for the pending banner and disabled page
  restart?: RestartInfo;
  // codex only: Codex runs inside WSL on native Windows (codexRunsInWsl): account terminals are refused, so the page
  // shows a banner instead of the sign-in and terminal buttons and the sign-in hint
  runsInWsl?: boolean;
  // Prefix of a new account folder for the add help, in the platform's spelling (~/.claude- / ~\.claude-); the
  // frontend falls back to its fixed ~/ prefix before the first state
  dirPrefix?: string;
  // Settings planswap.sidebar.showEmail: false hides the email line of every row (the host then sends no email)
  hideEmail?: boolean;
  // Directory of the account the host recommends while the current one runs low (recommend in src/recommend.ts); the
  // page shows it in a card above the list. Absent: nothing to recommend, recommendations are off, or a switch/restart banner is shown
  recommended?: string;
  // Setting planswap.sidebar.showRecommendation off: no card and no per-row exclude buttons
  hideRecommendation?: boolean;
  // The services an API card of this tab can use, in the order the add form lists them
  apiServices?: ApiServiceView[];
  // agy only: a localized warning banner (agy's sign-in cannot be recognized or switched on this system)
  notice?: string;
}

/** One API card service as the forms list it: id (codexProvider API_SERVICES / claudeProvider CLAUDE_API_SERVICES), display name ('' for custom, which the
 *  page labels itself), the preset endpoint (none for custom), whether a key is required and its cached models. */
export interface ApiServiceView {
  id: string;
  name: string;
  baseUrl?: string;
  keyRequired: boolean;
  // The cached model list (DeepSeek: its catalog models), offered at once; absent until one was loaded
  models?: string[];
}

/** The API card fields the add form sends; key '' means none (local servers, gateways) */
export interface ApiCardInput {
  service: string;
  baseUrl?: string;
  key: string;
  model: string;
}

export interface PanelState {
  active: TabMode;
  // UI locale resolved on the host (one of the host LOCALES, from getLocale())
  locale: Locale;
  claude: TabState;
  codex: TabState;
  // Absent without the CLI or saved agy accounts: the page then shows no agy tab
  agy?: TabState;
  // Setting planswap.usageDisplay; absent means 'remaining'
  usageDisplay?: UsageDisplay;
  // Shared planswap.usageWarningThreshold / usageErrorThreshold: remaining percentages at or below which a usage bar
  // turns to the warning / error color (error wins); absent means 30 / 10
  usageThresholds?: { warning: number; error: number };
}

export type ToWebview =
  | { type: 'state'; state: PanelState }
  // Answer to 'add'; error undefined means success. The host posts it even when the add flow throws
  | { type: 'addResult'; mode: TabMode; error?: string }
  // Answer to 'rename' for the row `dir`; error undefined means success. Also posted when the rename throws
  | { type: 'renameResult'; mode: TabMode; dir: string; error?: string }
  // The webview switches to that tab and focuses the input
  | { type: 'focusAdd'; mode: TabMode }
  // The sidebar was hidden; its page lives on, so API key fields are masked and a shown saved key is removed
  | { type: 'hidden' }
  // CLI and extension versions, shown in a card at the bottom of the panel
  | { type: 'versions'; items: Array<{ label: string; value: string }> }
  // Answer to 'providerModels' with the same request number: the model IDs, or a localized error
  | { type: 'providerModelsResult'; mode: TabMode; request: number; models?: string[]; error?: string }
  // Answer to 'saveProvider' for the card `dir`; error undefined means saved
  | { type: 'saveProviderResult'; mode: TabMode; dir: string; error?: string }
  // Answer to 'revealProviderKey': the card's saved key, the only message that carries a saved key to the page, posted
  // only on that explicit request; key undefined when the card has none or cannot be read (error: localized reason)
  | { type: 'providerKeyResult'; mode: TabMode; dir: string; key?: string; error?: string };

// Every message except 'ready' carries the page's mode; the host dispatches by it
export type FromWebview =
  | { type: 'ready' }
  | { type: 'install' | 'redetect'; mode: TabMode }
  // The user clicked a tab; the host remembers it
  | { type: 'setTab'; mode: TabMode }
  | { type: 'switch'; mode: TabMode; dir: string }
  | { type: 'terminal'; mode: TabMode; dir: string }
  | { type: 'subscriptionCheck'; mode: TabMode; dir: string }
  // Sent after the frontend's inline confirmation; the host only handles named rows
  | { type: 'remove'; mode: TabMode; dir: string }
  // shared: the add section's checkbox; the host treats a missing value as true. provider: an API card, with the
  // key typed in the sidebar (sent only in this message, providerModels and saveProvider; a saved key goes back to the
  // page only in providerKeyResult, on the user's explicit request)
  | { type: 'add'; mode: TabMode; name: string; shared: boolean; provider?: ApiCardInput }
  // List the models of a service's endpoint for an API card form. dir: the card being edited, whose saved key is used
  // when key is '' and service is the card's own. request: echoed in the answer so a stale list is ignored
  | { type: 'providerModels'; mode: TabMode; request: number; service: string; baseUrl?: string; key: string; dir?: string }
  // An API card edit form's values; key '' keeps the saved key, baseUrl applies to every card except Codex DeepSeek ones.
  // service: another service than the card's changes it; the saved key never follows (key '' then means no key)
  | { type: 'saveProvider'; mode: TabMode; dir: string; model: string; baseUrl?: string; key: string; service?: string }
  // The eye button of an API card's edit area: show that card's saved key (answer: providerKeyResult)
  | { type: 'revealProviderKey'; mode: TabMode; dir: string }
  // Convert an independent named account into one shared with the default account (the host confirms with a modal)
  | { type: 'share'; mode: TabMode; dir: string }
  // Convert a shared named account back into an independent one (links removed, default configuration copied; the host
  // confirms with a modal)
  | { type: 'unshare'; mode: TabMode; dir: string }
  // Only sent for named rows; the host ignores the default and external rows
  | { type: 'rename'; mode: TabMode; dir: string; label: string }
  // Row button: exclude the registered account from recommendations (excluded true) or include it again; the host
  // ignores the external row and treats a non-boolean value as true
  | { type: 'recommendExclude'; mode: TabMode; dir: string; excluded: boolean }
  // The recommendation card's close button (dir: the recommended account); handled by the panel itself, which hides the
  // card until the recommendation changes
  | { type: 'recommendDismiss'; mode: TabMode; dir: string }
  // After a card was dragged or moved with the keyboard: every row of the page in its new order, the current row
  // first as shown; the host stores the registered rows' names in that order and skips the external row
  | { type: 'reorder'; mode: TabMode; dirs: string[] }
  // reload / dismissBanner: the Codex host ignores them
  | { type: 'reload'; mode: TabMode }
  | { type: 'dismissBanner'; mode: TabMode }
  // enable: handled by the Codex host only
  | { type: 'enable'; mode: TabMode }
  // Per-page Tools buttons, footer toolbar buttons (mode = the current tab) and the usage refresh buttons
  | { type: 'tool'; mode: TabMode; tool: ToolId };
