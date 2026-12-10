import { describe, expect, it } from "vite-plus/test";

import { herdrSavedLabels, herdrTerminalLabel, herdrTitleKey } from "./terminalLabel";

const title = (value: string) => `\x1b]2;${value}\x07`;
const agent = (state: string) => `\x1b]7501;state=${state}:app=claude-code\x1b\\`;
const label = (...data: string[]) => herdrTerminalLabel(data.map((chunk) => ({ data: chunk })));

describe("herdrTerminalLabel", () => {
  it("names a prompt Shell and a command by its program", () => {
    expect(label(title("me@box:~/src") + "$ ")).toBe("Shell");
    expect(label(title("me@box:~/src"), title("nvim notes.md"))).toBe("Neovim");
    expect(label(title("me@box:~/src"), title("mise run dev") + "output")).toBe("mise");
    expect(label("no title yet")).toBeNull();
  });

  it("follows an agent's live title", () => {
    expect(
      label(title("me@box:~"), title("claude"), agent("working"), title("✳ Fix the build")),
    ).toBe("Fix the build");
    expect(label(title("me@box:~"), agent("idle"), title("claude"))).toBe("Claude Code");
  });

  it("forgets an agent once the shell prompt is back", () => {
    expect(label(agent("idle") + title("✳ Old task"), title("me@box:~"))).toBe("Shell");
    expect(label(agent("idle"), title("me@box:~"), title("make test"))).toBe("make");
  });
});

describe("herdrSavedLabels", () => {
  it("keeps one thread's labels by terminal id", () => {
    const byKey = {
      [herdrTitleKey("env", "thread:a", "term-1")]: "Shell",
      [herdrTitleKey("env", "thread:a", "term-2")]: "Neovim",
      [herdrTitleKey("env", "thread:ab", "term-1")]: "Pager",
      [herdrTitleKey("other", "thread:a", "term-1")]: "Pager",
    };
    expect(herdrSavedLabels(byKey, "env", "thread:a")).toEqual([
      ["term-1", "Shell"],
      ["term-2", "Neovim"],
    ]);
  });
});
