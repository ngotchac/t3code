// Ctrl+Shift+A opens the home screen. It is matched here rather than through
// the keybindings config, because the installed desktop backend validates that
// config and does not know a home command. It takes Ctrl+Shift+A from
// composer.mode, which stays reachable from the composer and its keybinding.
export const HOME_SHORTCUT_LABEL = "Ctrl+Shift+A";

export function isHomeShortcut(event: KeyboardEvent): boolean {
  return (
    event.ctrlKey &&
    event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    event.code === "KeyA" &&
    !event.repeat
  );
}
