import { createEmptyCard, fsrs, type Card as Memory } from "ts-fsrs";
import type { Card } from "./index.ts";

const algorithm = fsrs({ enable_fuzz: false });
type Snapshot = Omit<Memory, "due" | "last_review"> & { due: number; last_review?: number };
export type Progress = { current: Snapshot; previous?: Snapshot | null };
export type Change = { version: number } & (
  { action: "grade"; grade: 1 | 2 | 3 | 4 } |
  { action: "edit"; front: string; back: string } |
  { action: "suspend" | "resume" | "reset" | "undo" }
);

export function changeCard(card: Card, change: Change, now: number): Card | null {
  if (change.version !== card.version) return null;
  const next = { ...card, version: card.version + 1 };
  switch (change.action) {
    case "grade": {
      if (card.suspended || (card.progress?.current.due ?? 0) > now) return null;
      const previous = card.progress?.current ?? null;
      const result = algorithm.next(previous ?? createEmptyCard(now), now, change.grade).card;
      next.progress = { previous, current: { ...result, due: result.due.getTime(), last_review: now } };
      break;
    }
    case "undo": {
      const previous = card.progress?.previous;
      if (previous === undefined) return null;
      next.progress = previous && { current: previous };
      break;
    }
    case "reset": next.progress = null; break;
    case "edit": next.front = change.front; next.back = change.back; break;
    case "suspend": next.suspended = true; break;
    case "resume": next.suspended = false; break;
  }
  return next;
}

export function present(card: Card, now = Date.now()) {
  const { progress, ...fields } = card;
  const current = progress?.current;
  const due = current?.due ?? 0;
  const at = Math.max(now, due);
  const choices = algorithm.repeat(current ?? createEmptyCard(at), at);
  return {
    ...fields, due, reviews: current?.reps ?? 0, lapses: current?.lapses ?? 0,
    undo: progress?.previous !== undefined,
    intervals: ([1, 2, 3, 4] as const).map(grade => choices[grade].card.due.getTime() - at),
  };
}
