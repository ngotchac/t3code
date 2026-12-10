import { useAtomMount } from "@effect/atom-react";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { AsyncResult, type Atom } from "effect/reactivity";
import { useEffect } from "react";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { terminalEnvironment } from "../../state/terminal";
import { herdrTerminalLabel, herdrTitleKey, useHerdrTerminalLabels } from "./terminalLabel";

type Chunks = ReadonlyArray<{ readonly data: string }>;

/** Publishes a terminal's Herdr tab label, read from the output stream an atom holds. */
export function useHerdrLabelPublisher<A>(
  environmentId: EnvironmentId,
  threadId: ThreadId,
  terminalId: string,
  atom: Atom.Atom<A>,
  chunksOf: (value: A) => Chunks | null,
) {
  const setLabel = useHerdrTerminalLabels((state) => state.set);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publishes the tab's Herdr label, read from this terminal's output stream
  useEffect(() => {
    const key = herdrTitleKey(environmentId, threadId, terminalId);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const update = () => {
      timer = null;
      const chunks = chunksOf(appAtomRegistry.get(atom));
      if (chunks !== null) setLabel(key, herdrTerminalLabel(chunks));
    };
    update();
    // At most a few times a second: busy output would otherwise rescan on every chunk.
    const unsubscribe = appAtomRegistry.subscribe(atom, () => {
      timer ??= setTimeout(update, 300);
    });
    return () => {
      unsubscribe();
      if (timer !== null) clearTimeout(timer);
    };
  }, [environmentId, threadId, terminalId, atom, chunksOf, setLabel]);
}

const observedChunks = (
  value: AsyncResult.AsyncResult<{ readonly output: { readonly chunks: Chunks } }, unknown>,
) => (AsyncResult.isSuccess(value) ? value.value.output.chunks : null);

/**
 * Keeps the label of a tab that isn't on screen current. Only the shown tab has a viewport,
 * so this reads the others' output through the read-only observe stream (it starts nothing).
 */
export function HerdrLabelWatcher(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly terminalId: string;
}) {
  const atom = terminalEnvironment.observe({
    environmentId: props.environmentId,
    input: { threadId: props.threadId, terminalId: props.terminalId },
  });
  useAtomMount(atom);
  useHerdrLabelPublisher(
    props.environmentId,
    props.threadId,
    props.terminalId,
    atom,
    observedChunks,
  );
  return null;
}
