import { msg, plural, part } from "gt-react";

import { ensureClientSettingsHydrated, getClientSettings } from "~/hooks/useSettings";
import { m } from "~/i18n/messages";
import { readLocalApi } from "~/localApi";
import { HERDR_LAYOUT } from "~/components/herdr/HerdrTabs";
import { herdrShellLabel } from "~/components/herdr/terminalLabel";

let pendingConfirmations = 0;

/** Whether a terminal-close action is waiting on settings or user confirmation. */
export function isTerminalCloseConfirmPending(): boolean {
  return pendingConfirmations > 0;
}

export async function confirmTerminalClose(
  allLabels: readonly [string, ...string[]],
): Promise<boolean> {
  // As Herdr: a terminal at its shell prompt closes without asking.
  const [first, ...rest] = HERDR_LAYOUT
    ? allLabels.filter((label) => label !== herdrShellLabel())
    : allLabels;
  if (first === undefined) return true;
  const labels = [first, ...rest] as const;
  const localApi = readLocalApi();
  if (!localApi) return true;
  pendingConfirmations += 1;
  try {
    let shouldConfirm = true;
    try {
      await ensureClientSettingsHydrated();
      shouldConfirm = getClientSettings().confirmTerminalClose;
    } catch {
      // If saved settings cannot be read, keep the destructive confirmation.
    }
    if (!shouldConfirm) return true;
    return await localApi.dialogs.confirm(
      labels.length === 1
        ? [
            m(msg`Close terminal "${{ label: labels[0] }}"?`),
            m(msg("This stops the running process and clears its history.")),
          ].join("\n")
        : [
            m(
              msg`Close ${plural(
                { count: labels.length },
                {
                  one: part`${{ count: labels.length }} terminal`,
                  other: part`${{ count: labels.length }} terminals`,
                },
              )}?`,
            ),
            m(
              msg`This stops their running processes and clears their histories: ${{ labels: labels.map((label) => `"${label}"`).join(", ") }}.`,
            ),
          ].join("\n"),
      { variant: "destructive" },
    );
  } catch {
    return false;
  } finally {
    pendingConfirmations -= 1;
  }
}
