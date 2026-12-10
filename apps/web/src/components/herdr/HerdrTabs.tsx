import { useGT } from "gt-react";
import {
  FileIcon,
  GitCompareIcon,
  GlobeIcon,
  type LucideIcon,
  MessageSquareIcon,
  PanelRightIcon,
  Plus,
  SquareTerminalIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useEffectEvent } from "react";

import { cn } from "../../lib/utils";
import type { RightPanelSurface } from "../../rightPanelStore";

/**
 * Herdr-style thread layout: one tab bar over the thread, with the chat as the first tab
 * and terminals, previews and diffs beside it. Each tab fills the work area (the right
 * panel is always maximized), and the thread's header stays below the bar on every tab.
 */
export const HERDR_LAYOUT = true;

/**
 * A terminal tab's extra env in the Herdr layout. Its shell becomes `t3-herdr` (installed from
 * ~/nixos/shared/bin), which runs the tab in herdr-core: in the thread's Herdr space, alive
 * after T3 Code quits, and attached again when T3 reopens the tab.
 */
export function herdrTerminalEnv(
  terminalId: string,
  threadTitle: string | null | undefined,
): Record<string, string> {
  if (!HERDR_LAYOUT) return {};
  return {
    T3CODE_TERMINAL_SHELL: "t3-herdr",
    T3_HERDR_TERMINAL: terminalId,
    ...(threadTitle ? { T3_HERDR_TITLE: threadTitle } : {}),
  };
}

/** The terminal background of Herdr's "alacritty" theme, shared by a shown terminal tab. */
export const HERDR_TERMINAL_BACKGROUND = "#1f1f1f";

const KIND_ICONS: Partial<Record<RightPanelSurface["kind"], LucideIcon>> = {
  terminal: SquareTerminalIcon,
  preview: GlobeIcon,
  diff: GitCompareIcon,
  file: FileIcon,
  files: FileIcon,
};

interface TabEntry {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly title: string;
  readonly surface: RightPanelSurface | null;
}

export function HerdrTabBar(props: {
  readonly surfaces: readonly RightPanelSurface[];
  /** The shown panel surface, or null while the Chat tab is shown. */
  readonly activeSurfaceId: string | null;
  readonly titleOf: (surface: RightPanelSurface) => string;
  readonly onShowChat: () => void;
  readonly onActivate: (surface: RightPanelSurface) => void;
  readonly onClose: (surface: RightPanelSurface) => void;
  readonly onNewTerminal: (() => void) | null;
}) {
  const gt = useGT();
  const tabs: TabEntry[] = [
    { id: "chat", icon: MessageSquareIcon, title: gt`Chat`, surface: null },
    ...props.surfaces.map((surface) => ({
      id: surface.id,
      icon: KIND_ICONS[surface.kind] ?? PanelRightIcon,
      title: props.titleOf(surface),
      surface,
    })),
  ];
  const activeId = props.activeSurfaceId ?? "chat";
  return (
    <div className="drag-region flex h-10 min-h-10 shrink-0 items-end pr-3 pl-5" data-herdr-tabbar>
      <div className="flex min-w-0 items-end">
        {tabs.map((tab, index) => {
          const active = tab.id === activeId;
          const nextActive = tabs[index + 1]?.id === activeId;
          const Icon = tab.icon;
          const surface = tab.surface;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-label={surface ? undefined : tab.title}
              tabIndex={-1}
              aria-selected={active}
              onClick={() => (surface ? props.onActivate(surface) : props.onShowChat())}
              onMouseDown={(event) => {
                if (event.button === 1) event.preventDefault();
              }}
              onAuxClick={(event) => {
                if (event.button === 1 && surface) props.onClose(surface);
              }}
              // A shown terminal tab takes the terminal's color, so tab and terminal read as one sheet.
              style={
                active && surface?.kind === "terminal"
                  ? {
                      backgroundColor: HERDR_TERMINAL_BACKGROUND,
                      borderColor: HERDR_TERMINAL_BACKGROUND,
                      color: "#cccccc",
                    }
                  : undefined
              }
              className={cn(
                // Tabs are as wide as their title, as in Herdr, and shrink when the bar is full.
                // The active one keeps the same box, so nothing moves when another tab is shown.
                "group/tab relative flex h-9 max-w-64 min-w-0 shrink cursor-pointer items-center gap-2 rounded-t-xl border border-b-0 text-xs [-webkit-app-region:no-drag]",
                surface ? "pr-1.5 pl-3" : "px-3",
                active
                  ? "z-10 -mb-px h-[calc(2.25rem+1px)] border-border/70 bg-background font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
                // A thin divider between two tabs that are not shown, as in Herdr.
                !active &&
                  !nextActive &&
                  index < tabs.length - 1 &&
                  "after:absolute after:top-2.5 after:right-0 after:h-3.5 after:w-px after:bg-border",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "opacity-90" : "opacity-70")} />
              {surface ? <span className="min-w-0 truncate">{tab.title}</span> : null}
              {surface ? (
                <button
                  type="button"
                  aria-label={gt`Close ${{ title: tab.title }}`}
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-md hover:bg-foreground/10",
                    active ? "opacity-70" : "opacity-0 group-hover/tab:opacity-70",
                  )}
                  onClick={(event) => {
                    event.stopPropagation();
                    props.onClose(surface);
                  }}
                >
                  <XIcon className="size-3" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      {props.onNewTerminal ? (
        <button
          type="button"
          aria-label={gt`New terminal tab`}
          className="mb-1.5 ml-1.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground [-webkit-app-region:no-drag]"
          onClick={props.onNewTerminal}
        >
          <Plus className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/** The tab after (1) or before (-1) the shown one, wrapping. Null is the Chat tab. */
export function cycledTab(
  surfaces: readonly RightPanelSurface[],
  activeSurfaceId: string | null,
  direction: 1 | -1,
): RightPanelSurface | null {
  const ids: Array<string | null> = [null, ...surfaces.map((surface) => surface.id)];
  const index = Math.max(0, ids.indexOf(activeSurfaceId));
  const next = ids[(index + direction + ids.length) % ids.length] ?? null;
  return surfaces.find((surface) => surface.id === next) ?? null;
}

const isArrow = (code: string) => code === "ArrowLeft" || code === "ArrowRight";

/** A text field keeps Ctrl+Shift+Left/Right to select words; a terminal's input textarea doesn't count. */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest("[data-terminal-owner]")) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  );
}

/**
 * Herdr's tab keys, in the capture phase so they work from inside a terminal too:
 * Ctrl+Shift+T opens a terminal tab, Ctrl+Shift+Left/Right move between tabs
 * (except in a text field, where they select words).
 */
export function useHerdrTabKeys(props: {
  readonly enabled: boolean;
  readonly onNewTerminal: () => void;
  readonly onCycle: (direction: 1 | -1) => void;
}) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) return;
    if (event.code === "KeyT" && !event.repeat) props.onNewTerminal();
    else if (isArrow(event.code) && !isTextField(event.target))
      props.onCycle(event.code === "ArrowRight" ? 1 : -1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- attaches a window keydown listener while mounted
  useEffect(() => {
    if (!props.enabled) return;
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [props.enabled]);
}
