/**
 * A terminal tab's name as Herdr's tabs mod gives it: "Shell" at a prompt, the program's
 * name while a command runs, and an agent's own live title (its task) while it works.
 *
 * Read from the output: the shell titles the terminal with `user@host:path` at its prompt
 * and with the command line while it runs (OSC 0 or 2); agents send OSC 7501 besides.
 */

import { msg } from "gt-react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { m } from "../../i18n/messages";

// Herdr's names (herdr-app defaults/programs.json) for the programs seen most.
const PROGRAM_NAMES: Record<string, string> = {
  claude: "Claude Code",
  "claude-code": "Claude Code",
  codex: "Codex",
  opencode: "OpenCode",
  gemini: "Gemini",
  vim: "Vim",
  nvim: "Neovim",
  hx: "Helix",
  less: "Pager",
  lazygit: "Git Changes",
  git: "Git",
  gh: "GitHub",
  glab: "GitLab",
  htop: "Activity",
  ssh: "SSH",
};

const SEQUENCE = /\x1b\](0|2|7501);([^\x07\x1b]*)(?:\x07|\x1b\\)/g;
// Enough to find an agent's last 7501 behind its title, without reading a long history.
const SCAN_LIMIT = 256 * 1024;

const isPromptTitle = (title: string) => /^[~/]/.test(title) || /^[^\s@]+@[^\s:]+:/.test(title);

// As the tabs mod: drop a leading status glyph, keep a leading bracket or quote.
const cleanTitle = (title: string) => title.replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").trim();

/** A terminal at its shell prompt: Herdr closes such a tab without asking. */
export const herdrShellLabel = () => m(msg("Shell"));

const programName = (command: string) => {
  const word = command.trim().split(/\s+/)[0] ?? "";
  const base = word.split("/").at(-1) ?? word;
  return PROGRAM_NAMES[base] ?? base;
};

// The title and agent sequences, newest first.
function* sequencesFromEnd(chunks: ReadonlyArray<{ readonly data: string }>) {
  let scanned = 0;
  for (let index = chunks.length - 1; index >= 0 && scanned < SCAN_LIMIT; index -= 1) {
    const data = chunks[index]!.data;
    scanned += data.length;
    yield* [...data.matchAll(SEQUENCE)].reverse();
  }
}

export function herdrTerminalLabel(
  chunks: ReadonlyArray<{ readonly data: string }>,
): string | null {
  let title: string | null = null;
  for (const [, code, value = ""] of sequencesFromEnd(chunks)) {
    if (title === null) {
      if (code === "7501") continue;
      if (value === "") return null;
      if (isPromptTitle(value)) return herdrShellLabel();
      title = value;
      continue;
    }
    if (code === "7501") {
      const app = /(?:^|:)app=([^:;]+)/.exec(value)?.[1] ?? "agent";
      const name = PROGRAM_NAMES[app] ?? programName(app);
      const live = cleanTitle(title);
      return live && live.toLowerCase() !== app && programName(live) !== name ? live : name;
    }
    // The prompt the command started from: no agent spoke since.
    if (isPromptTitle(value)) break;
  }
  return title === null ? null : programName(title);
}

const MAX_KEPT_LABELS = 200;

/**
 * The Herdr labels of the terminals, by `herdrTitleKey`, fed from their output. Kept across
 * reloads: a reattached terminal replays its screen but not its title, so the last one stays.
 */
export const useHerdrTerminalLabels = create<{
  readonly byKey: Readonly<Record<string, string>>;
  readonly set: (key: string, label: string | null) => void;
}>()(
  persist(
    (set) => ({
      byKey: {},
      set: (key, label) =>
        set((state) => {
          if (label === null || state.byKey[key] === label) return state;
          const { [key]: _previous, ...rest } = state.byKey;
          const kept = Object.entries(rest).slice(-(MAX_KEPT_LABELS - 1));
          return { byKey: { ...Object.fromEntries(kept), [key]: label } };
        }),
    }),
    {
      name: "t3code:herdr-terminal-labels:v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ byKey: state.byKey }),
    },
  ),
);

export const herdrTitleKey = (environmentId: string, threadId: string, terminalId: string) =>
  JSON.stringify([environmentId, threadId, terminalId]);

/** A thread's saved labels by terminal id, also for tabs the server doesn't run yet. */
export function herdrSavedLabels(
  byKey: Readonly<Record<string, string>>,
  environmentId: string,
  threadId: string,
): Array<readonly [string, string]> {
  const prefix = herdrTitleKey(environmentId, threadId, "").slice(0, -3);
  return Object.entries(byKey).flatMap(([key, label]) => {
    if (!key.startsWith(prefix)) return [];
    const terminalId: unknown = JSON.parse(key)[2];
    return typeof terminalId === "string" ? [[terminalId, label] as const] : [];
  });
}
