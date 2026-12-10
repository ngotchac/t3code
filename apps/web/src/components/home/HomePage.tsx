import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  ChevronRightIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  MessageCircleQuestionIcon,
  MoonIcon,
} from "lucide-react";
import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";

import { contextMenuSourceOf } from "~/contextMenuSource";
import { isElectron } from "../../env";
import { useNowSecond } from "../../hooks/useNowSecond";
import { useThreadActionMenu } from "../../hooks/useThreadActionMenu";
import { cn } from "../../lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import {
  useDelegatedUnderParent,
  useProjects,
  useQuietThreadShells,
  useServerConfigs,
} from "../../state/entities";
import { formatRelativeTime } from "../../timestampFormat";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";

// The home page, after Herdr's my-home mod: the date, then every thread on every
// environment, grouped by what it needs from you. Snoozed and settled threads come
// last, folded, unless they need you or are done.

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

type GroupId = "needs-you" | "done" | "idle" | "working" | "parked";

const NEEDS_YOU: ReadonlySet<ThreadListStatus> = new Set([
  "approval",
  "input",
  "request",
  "failed",
  "limited",
]);
const BUSY: ReadonlySet<ThreadListStatus> = new Set(["preparing", "working"]);

interface HomeRow {
  readonly thread: EnvironmentThreadShell;
  readonly status: ThreadListStatus;
  readonly unread: boolean;
}

function groupOf(row: HomeRow, parked: boolean): GroupId {
  if (NEEDS_YOU.has(row.status)) return "needs-you";
  if (BUSY.has(row.status)) return "working";
  if (row.unread) return "done";
  return parked ? "parked" : "idle";
}

const newestFirst = (a: HomeRow, b: HomeRow) =>
  b.thread.updatedAt.localeCompare(a.thread.updatedAt);

export function HomePage() {
  const gt = useGT();
  const now = useNowSecond();
  const threads = useQuietThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const serverConfigs = useServerConfigs();
  const projects = useProjects();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const [parkedOpen, setParkedOpen] = useState(false);
  const contentArea = workspaceAreaProps("home", 1, gt({ context: "the home screen" })`Home`);

  const partition = partitionThreadList({
    threads,
    now: new Date(now).toISOString(),
    delegatedUnderParent,
    snoozeEnvironmentIds: serverConfigs,
    settlementEnvironmentIds: serverConfigs,
  });
  const parkedKeys = new Set(
    [...partition.snoozedThreads, ...partition.settledThreads].map((thread) =>
      scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
    ),
  );
  const groups: Record<GroupId, HomeRow[]> = {
    "needs-you": [],
    done: [],
    idle: [],
    working: [],
    parked: [],
  };
  for (const thread of partition.visibleThreads) {
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const lastVisitedAt = resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtById[key],
    );
    const row = {
      thread,
      status: resolveThreadListRowStatus({ ...thread, lastVisitedAt }),
      unread: hasUnseenCompletion({ ...thread, lastVisitedAt }),
    };
    groups[groupOf(row, parkedKeys.has(key))].push(row);
  }
  const projectTitle = (thread: EnvironmentThreadShell) =>
    projects.find(
      (project) =>
        project.environmentId === thread.environmentId && project.id === thread.projectId,
    )?.title ?? null;
  const projectCwd = (thread: EnvironmentThreadShell) =>
    projects.find(
      (project) =>
        project.environmentId === thread.environmentId && project.id === thread.projectId,
    )?.workspaceRoot ?? null;

  const sections: ReadonlyArray<{
    readonly id: GroupId;
    readonly title: string;
    readonly icon: ReactNode;
  }> = [
    {
      id: "needs-you",
      title: gt({ context: "home group" })`Needs you`,
      icon: <MessageCircleQuestionIcon className="size-4 text-warning" />,
    },
    {
      id: "done",
      title: gt({ context: "home group" })`Done`,
      icon: <CircleCheckIcon className="size-4 text-success" />,
    },
    {
      id: "idle",
      title: gt({ context: "home group" })`Idle`,
      icon: <CircleDotIcon className="size-4 text-muted-foreground" />,
    },
    {
      id: "working",
      title: gt({ context: "home group" })`Working`,
      icon: <CircleDashedIcon className="size-4 animate-spin text-info" />,
    },
    {
      id: "parked",
      title: gt({ context: "home group: snoozed and settled threads" })`Snoozed and settled`,
      icon: <MoonIcon className="size-4 text-muted-foreground" />,
    },
  ];

  return (
    <SidebarInset
      {...contentArea}
      role="main"
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 pt-6 pb-12">
          <header className="flex items-baseline justify-between gap-4">
            <h1 className="text-2xl font-semibold tracking-tight">{dateFormat.format(now)}</h1>
            <time className="text-muted-foreground tabular-nums">{timeFormat.format(now)}</time>
          </header>
          {sections.map((section) => {
            const rows = groups[section.id].toSorted(newestFirst);
            if (rows.length === 0) return null;
            const foldable = section.id === "parked";
            const open = !foldable || parkedOpen;
            return (
              <section key={section.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  disabled={!foldable}
                  onClick={() => setParkedOpen((value) => !value)}
                  className="flex items-center gap-2 px-2 py-1 text-left text-sm font-medium text-muted-foreground enabled:hover:text-foreground"
                >
                  {section.icon}
                  <span>{section.title}</span>
                  <span className="text-xs tabular-nums">{rows.length}</span>
                  {foldable ? (
                    <ChevronRightIcon
                      className={cn("size-3.5 transition-transform", open && "rotate-90")}
                    />
                  ) : null}
                </button>
                {open
                  ? rows.map((row) => (
                      <HomeThreadRow
                        key={scopedThreadKey(
                          scopeThreadRef(row.thread.environmentId, row.thread.id),
                        )}
                        row={row}
                        nowMs={now}
                        projectTitle={projectTitle(row.thread)}
                        projectCwd={projectCwd(row.thread)}
                      />
                    ))
                  : null}
              </section>
            );
          })}
        </div>
      </div>
    </SidebarInset>
  );
}

function HomeThreadRow(props: {
  row: HomeRow;
  nowMs: number;
  projectTitle: string | null;
  projectCwd: string | null;
}) {
  const { thread, unread } = props.row;
  const navigate = useNavigate();
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const { openMenu } = useThreadActionMenu({
    threadRef,
    projectCwd: props.projectCwd,
    canShareWithGuest: false,
  });
  const pr = thread.linkedPullRequest ?? thread.branchPullRequest ?? null;
  const updated = formatRelativeTime(thread.updatedAt, props.nowMs);
  const open = () =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: thread.environmentId, threadId: thread.id },
    });
  const onContextMenu = (event: ReactMouseEvent) => {
    event.preventDefault();
    openMenu({ x: event.clientX, y: event.clientY }, contextMenuSourceOf(event));
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter") open();
      }}
      onContextMenu={onContextMenu}
      className="group flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden"
    >
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", unread ? "bg-success" : "bg-transparent")}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate text-sm", unread && "font-medium")}>{thread.title}</span>
        <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          {props.projectTitle ? <span className="truncate">{props.projectTitle}</span> : null}
          {thread.branch ? <span className="truncate font-mono">{thread.branch}</span> : null}
          {pr ? (
            <a
              href={pr.url}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => event.stopPropagation()}
              className="shrink-0 tabular-nums hover:text-foreground hover:underline"
            >
              {`#${pr.number}`}
            </a>
          ) : null}
        </span>
      </div>
      {updated ? (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{updated.label}</span>
      ) : null}
    </div>
  );
}
