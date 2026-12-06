// A tiny "something Ours may have changed" signal. The db layer calls it after
// writes; the sync runtime listens and pushes (push on change, AGENTS.md M4).
// Kept here so src/db doesn't import src/sync.

type Listener = () => void;
const listeners = new Set<Listener>();

export function onLocalChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyLocalChange(): void {
  for (const l of listeners) l();
}
