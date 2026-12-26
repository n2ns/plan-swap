<p align="center">
  <img src="resources/icon.png" alt="PlanSwap" width="80" height="80">
</p>

# PlanSwap

**Track usage limits and switch accounts for Claude Code, Codex and Antigravity CLI (`agy`).** PlanSwap puts all three in one sidebar in VS Code, VSCodium and Antigravity IDE.

[![Open VSX](https://img.shields.io/open-vsx/v/n2ns/planswap?style=flat&label=Open%20VSX&color=007ec6)](https://open-vsx.org/extension/n2ns/planswap)
[![Open VSX downloads](https://img.shields.io/open-vsx/dt/n2ns/planswap?style=flat&label=Open%20VSX%20downloads&color=2ea44f)](https://open-vsx.org/extension/n2ns/planswap)
[![CI](https://img.shields.io/github/actions/workflow/status/n2ns/plan-swap/test.yml?branch=main&style=flat&label=CI)](https://github.com/n2ns/plan-swap/actions/workflows/test.yml)
[![License](https://img.shields.io/github/license/n2ns/plan-swap?style=flat&label=License&color=64748b)](https://github.com/n2ns/plan-swap/blob/main/LICENSE)
[![Stars](https://img.shields.io/github/stars/n2ns/plan-swap?style=flat&label=Stars&color=e3b341&logo=github)](#-star-history)

[Install for VS Code](https://marketplace.visualstudio.com/items?itemName=n2ns.planswap) · [Install from Open VSX](https://open-vsx.org/extension/n2ns/planswap) · [Quick start](#quick-start) · [User guide](docs/user-guide.md)

**Running low on Codex?** Check when your limit resets. If PlanSwap suggests another Codex account, you can open a terminal with that account and keep your editor on the current one. To switch the editor too, follow the [restart steps](#supported-editors).

<p align="center">
  <img src="resources/planswap-sidebar-claude.png" alt="PlanSwap sidebar, Claude tab: three accounts with usage limit bars and the Tools section" width="31%">
  <img src="resources/planswap-sidebar-codex.png" alt="PlanSwap sidebar, Codex tab: three accounts with usage limit bars and the Tools section" width="31%">
  <img src="docs/images/planswap-sidebar-agy.png" alt="Antigravity CLI tab with model group limits for two saved sign-ins" width="31%">
</p>

*Sidebar previews with sample accounts. The agy tab switches the CLI sign-in only.*

⭐ If PlanSwap helps you choose an account before you hit a limit, [star PlanSwap on GitHub](https://github.com/n2ns/plan-swap).

## Features

| Tool | Usage shown in the sidebar | When a switch takes effect |
| --- | --- | --- |
| Claude Code | Subscription limits and reset times | New sessions use the selected account. Reload the window for open panels. |
| Codex | Subscription limits and reset times | Enable switching once, then restart the editor or remote server after each switch. |
| Antigravity CLI (`agy`) | 5-hour and 7-day limits by model group for the current account. Other cards show the last check. | New `agy` sessions use the selected Google account. The desktop IDE keeps its own sign-in. |

### Know when to switch

For **Claude Code and Codex subscriptions**, check usage on demand or let PlanSwap refresh it automatically. The status bar shows the current accounts at a glance, for example `Claude 97% · Codex 82%`.

- **Low quota alert.** By default, PlanSwap warns you when you have 20% or less left on a 5-hour or 7-day limit.
- **Account suggestions.** When you reach the suggestion threshold (10% remaining by default), PlanSwap looks for a better option in the same tab. It compares the lowest remaining percentage on each account, ignoring model-specific limits. You can exclude accounts from suggestions.
- **You decide when to switch.** Both thresholds are adjustable. You can also launch the CLI from the recommendation card without changing the editor’s account.

### Manage your accounts

- **One sidebar, one tab per tool**: tabs appear for detected tools and saved accounts. A fresh setup offers installation links for Claude Code, Codex and Antigravity CLI ([guide](docs/user-guide.md#switch-antigravity-cli-agy-accounts)).
- **Your own order**: drag the cards into the order you want (the current account stays first); it is kept for every editor on the same machine or WSL distribution.
- **Linked or independent Claude Code and Codex accounts**: share the default account's setup and history, or keep them separate.
- **API cards**: connect Claude Code or Codex to services such as DeepSeek, Kimi, OpenRouter or Ollama. API cards have no subscription usage bars or account recommendations ([Claude](docs/user-guide.md#use-a-claude-api-card), [Codex](docs/user-guide.md#use-an-api-card)).
- **Tools**: open your rules file and the official extension's settings, update the CLI, check linked accounts and repair their links.
- **Six languages**: English, Simplified Chinese, Traditional Chinese, Spanish, Japanese and Korean.

Every setting is listed in the [user guide](docs/user-guide.md#change-language-and-display-settings).

## Requirements

- A VS Code 1.107+ compatible editor: VS Code, Antigravity IDE or VSCodium, in a WSL remote window, on native Windows, on macOS, on a local Linux desktop or in another remote window. The minimum stays at 1.107 for compatibility with Antigravity IDE.
- For Claude Code or Codex, install the corresponding official extension where the window runs. For Antigravity CLI, install `agy` there (inside WSL for a WSL window).
- Terminal sign-in and usage checks look for `claude` and `codex` on PATH, then in `~/.local/bin` on Linux, WSL and macOS, then in the corresponding official extension.
- For Codex switching on WSL and Linux: Bash as the login shell; on macOS: zsh or bash.
- For Codex switching in a VS Code or VSCodium WSL window: the extension that connects the window reads the PlanSwap block in that editor's `server-env-setup` before its WSL server starts, so each editor keeps its own Codex selection. VS Code uses Microsoft's Remote - WSL; VSCodium needs the [wsl-remote](https://open-vsx.org/extension/n2ns/wsl-remote) extension (`n2ns.wsl-remote`).

## Supported editors

A Claude switch applies to new sessions; reload the window to move open panels over. A Codex switch needs a restart:

| Environment | After switching a Codex account |
| --- | --- |
| Antigravity IDE or VSCodium in WSL | PlanSwap restarts the WSL server after you confirm; reload each disconnected window. VSCodium connects through the [wsl-remote](https://open-vsx.org/extension/n2ns/wsl-remote) extension. |
| VS Code in WSL | Close all VS Code windows of that distribution, then reopen them. |
| Native Windows | Fully quit the editor and start it again from the Start menu or taskbar. |
| macOS | Fully quit the editor (⌘Q) and open it again from the Dock, Launchpad or Finder. |
| Local Linux or other remote windows | Restart the editor or remote server as PlanSwap's instructions show. |

**Save your work before switching Codex accounts**: the restart closes integrated terminals and running CLI sessions. Step-by-step instructions: [user guide](docs/user-guide.md#select-an-account-and-apply-it).

## Install

Search for **PlanSwap** in the Extensions view of a **WSL window** (the extension runs on the WSL side), a local Windows window or a macOS window, and click **Install**.

- VS Code: [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=n2ns.planswap)
- Antigravity IDE, VSCodium: [Open VSX](https://open-vsx.org/extension/n2ns/planswap)

With a downloaded `.vsix` file, run **Extensions: Install from VSIX...** in the same kind of window instead.

## Quick start

Open **PlanSwap** in the activity bar. On the Claude and Codex tabs, the `default` row is your existing account.

**Claude**

1. Click **+** (**Add account**), type a name and press Enter. Keep **Linked to the default account (recommended)** selected to reuse your setup, or choose **Independent** to keep it separate.
2. Click the row's **Log in** button and sign in in the terminal.
3. Click the **Switch to this account** arrow icon and confirm.

**Codex**

1. On the Codex tab, click **Enable Codex switching** and confirm.
2. Add an account and sign in, as for Claude.
3. Switch to it and follow the [restart steps](#supported-editors) for your environment.

**Antigravity CLI (`agy`)**

1. Sign in to `agy` and check that the **agy** tab shows your Google account. PlanSwap saves a local copy of the sign-in.
2. Click **+**, choose **Open agy**, then run `/logout` followed by `/login` in agy to add another Google account.
3. Select the switch button on a saved account and start a new `agy` session. See the [agy guide](docs/user-guide.md#switch-antigravity-cli-agy-accounts) for Linux keyring restrictions.

## Linked and independent accounts

When adding a Claude Code or Codex account, choose what it shares with the default account.

| | Linked | Independent |
| --- | --- | --- |
| Settings, rules and skills | The default account's | A copy, changed separately |
| History and sessions | The default account's | Its own |
| Sign-in | Its own | Its own |
| Claude MCP servers, MCP sign-ins and project trust | Kept in sync with the default account, in both directions, when you switch | A copy of the servers, changed separately; its own sign-ins |

You can change an account's mode later, and **Re-link** in Tools checks linked accounts after you change the default setup and offers **Repair** for what it finds. PlanSwap also runs this check in the background, adds the default account's MCP servers that a linked Claude account lacks, and notifies you when something else can be repaired ([user guide](docs/user-guide.md#change-an-existing-account-mode)).

## Known limitations

- **Open sessions keep their account** until you reload (Claude) or restart (Codex, agy).
- **Switching is not per window**: other windows of the same editor switch too.
- **Continuing another account's session can fail**, especially between Codex accounts in different ChatGPT organizations.
- **Some sign-ins apply to every account**, such as an `ANTHROPIC_API_KEY` in the environment; PlanSwap warns you ([details](docs/user-guide.md#sign-ins-that-apply-to-every-account)).
- **On macOS**, linked Claude accounts do not share sign-ins to OAuth MCP servers, which Claude Code keeps in the Keychain; sign in to such servers in each account. Codex switching follows the login shell's startup file, so a slow shell setup can keep the editor from picking it up, and the Codex and Claude desktop apps do not follow it ([details](docs/user-guide.md#linked-accounts-on-macos)).
- **On Windows**, linking individual files requires Developer Mode or an editor running as administrator. Otherwise, PlanSwap offers a one-time copy of small configuration files. Codex thread databases stay per account ([details](docs/user-guide.md#linking-on-windows)). While the Codex extension runs Codex inside WSL (`chatgpt.runCodexInWindowsSubsystemForLinux`), manage Codex accounts from a WSL window ([details](docs/user-guide.md#enable-once)).
- **Not yet verified everywhere**: switching and usage limits have been tested end to end with real accounts in Antigravity IDE, VS Code and VSCodium in WSL, on native Windows and on a local Linux desktop. In VS Code on macOS (Intel, zsh), Claude accounts were tested end to end with a real account, and Codex switching without a Codex sign-in. Other remote windows have not been tested with real accounts.
- **API cards** (DeepSeek, OpenRouter, Z.ai, Kimi, xAI, Ollama, LM Studio or a custom Responses endpoint) use independent Codex configuration and do not provide per-window backend isolation. Real-client acceptance is partly pending; see the [guide](docs/user-guide.md#use-an-api-card) and [TODO](TODO.md).
- **agy (Antigravity CLI)** has one sign-in per machine or WSL distribution: PlanSwap keeps a copy of each account's sign-in and writes the chosen one back, so a switch applies to every agy session started afterwards, and in WSL only to the agy inside WSL. It does not switch the Antigravity desktop IDE's sign-in. The sign-in file and the usage report were checked with agy 1.5.10 on WSL; switching between real accounts, and macOS and Windows, are pending ([TODO](TODO.md)).
- **Claude API cards** (DeepSeek, Kimi, OpenRouter, Z.ai, Ollama or a custom Anthropic-compatible endpoint) run Claude Code against another service; Anthropic does not support Claude Code with non-Claude models, and acceptance with real services is pending ([guide](docs/user-guide.md#use-a-claude-api-card), [TODO](TODO.md)).

## Privacy

PlanSwap has no telemetry. Its only network requests of its own are model lists for API cards (`GET <endpoint>/models`): after the editor starts, without any key, for OpenRouter and for Ollama and LM Studio on this machine; and from an API card form, to the endpoint you chose with the key you entered, when no saved list covers it. Usage limits are read through the official `claude`, `codex` and `agy` CLIs, which contact their own services as usual. For missing agy plan names, PlanSwap starts a hidden agy session without sending a prompt. When Claude usage is unavailable, a minimal official CLI model request can check subscription access; it may consume a small amount of quota. PlanSwap never copies, moves or sends your Claude or Codex sign-in; for agy, which has a single sign-in, it keeps a private copy of each account's sign-in on this machine to switch between them; between linked Claude accounts it syncs only the sign-ins to MCP servers, and it changes your shell or environment configuration only after you confirm (afterwards it keeps the blocks it added up to date). Details: [privacy](docs/privacy.md).

API keys entered for API cards are saved in plaintext in each card's own Codex configuration or Claude `settings.json`. Codex or Claude Code sends those cards' model requests directly to the card's service; PlanSwap does not proxy requests or check subscription quotas for them.

## Uninstall

Before uninstalling PlanSwap:

1. Switch Claude back to `default` and reload the window.
2. If you enabled Codex switching, run **Codex Account: Disable Codex Account Switching** from the Command Palette to remove its shell configuration and the blocks in each editor's `server-env-setup` (on Windows, the user environment variable `CODEX_HOME`; on macOS, the block in your shell startup file).
3. Uninstall PlanSwap from the Extensions view in the window where you installed it (WSL, Windows or macOS).

Your account directories (`~/.claude-<name>` and `~/.codex-<name>`) are kept, including the `.planswap-sync.json` file of each linked Claude account. To clear PlanSwap's saved account list, display names and usage records as well, delete `~/.config/planswap/state.json`. This does not delete the accounts' own files. PlanSwap's copies of agy sign-ins are in `~/.config/planswap/agy/`; deleting that folder removes them and leaves agy's own current sign-in as it is.

## Documentation

- [User guide](docs/user-guide.md): step-by-step account setup, switching, usage limits, tools and troubleshooting.
- [Privacy](docs/privacy.md): what PlanSwap reads, stores, changes and sends.
- [Changelog](CHANGELOG.md): changes in each release.
- [Blog post](https://n2ns.com/blog/switch-claude-code-codex-accounts-planswap): why PlanSwap exists and how it switches Claude Code and Codex accounts.

## Contributing

The [feature reference](docs/features.md) describes the detailed behavior of accounts, switching and panel tools. Building, testing and packaging are covered in [development](docs/development.md).

## Disclaimer

PlanSwap is an independent community project and is not affiliated with, endorsed by, or sponsored by Anthropic or OpenAI.

## More from N2NS Lab

- [Antigravity Panel](https://github.com/n2ns/antigravity-panel) — Check quotas and reset times in Antigravity IDE or through the Antigravity CLI in VS Code.
- [WSL Remote](https://github.com/n2ns/wsl-remote) — Open WSL 2 folders in VSCodium and run your terminal inside Linux.

## ⭐ Star History

<a href="https://www.star-history.com/#n2ns/plan-swap&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=n2ns/plan-swap&amp;type=Date&amp;theme=dark">
    <img src="https://api.star-history.com/svg?repos=n2ns/plan-swap&amp;type=Date" alt="PlanSwap Star History" width="100%">
  </picture>
</a>

## License

[Apache License 2.0](LICENSE)

Built by [N2NS Lab](https://n2ns.com).
