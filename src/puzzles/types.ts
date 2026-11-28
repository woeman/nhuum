// The contract every ritual (puzzle type) implements. Adding a new ritual is:
// a solver, a verified bank in src/content/banks/, a view, and one entry in
// src/puzzles/registry.ts. Nothing else in the app needs to know its rules.

import type { NumeralMode } from '../core/storage.ts';

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export interface PuzzleBase {
  id: string;
  /** Bump when a puzzle's content changes; completions are keyed by id@v. */
  v: number;
  difficulty: Difficulty;
}

export interface BoardContext<P extends PuzzleBase, S> {
  puzzle: P;
  state: S;
  numerals: NumeralMode;
  showConflicts: boolean;
  reducedMotion: boolean;
  /** Called after every change the player makes (autosave). */
  onChange(state: S): void;
  /** Called once when the board reaches a valid solution. */
  onSolved(state: S): void;
  /** For haptics and sound. */
  onFeedback(kind: 'place' | 'erase' | 'note' | 'invalid' | 'step' | 'select'): void;
  /** Set an accessible status line (announced politely). */
  announce(text: string): void;
}

export interface BoardController {
  destroy(): void;
  undo(): void;
  canUndo(): boolean;
  /** Reveal one step of the stored solution. Returns false when there is nothing to reveal. */
  hint(): boolean;
  restart(): void;
  setNumerals(mode: NumeralMode): void;
  setConflicts?(on: boolean): void;
}

export interface Ritual<P extends PuzzleBase = PuzzleBase, S = unknown> {
  id: string;
  /** In-world name. */
  name: string;
  /** The ordinary name, always shown with it. */
  standard: string;
  /** One line under the name. */
  summary: string;
  /** Plain rules, shown on the ritual card and in help. */
  rules: string[];
  /** Controls, for the help sheet. */
  controls: string[];
  /** Asset manifest id for its icon. */
  icon: string;
  puzzles: P[];
  initialState(p: P): S;
  /** Rebuild saved state, or null if it does not fit this puzzle (then start fresh). */
  restoreState(p: P, saved: unknown): S | null;
  isSolved(p: P, s: S): boolean;
  /** 0..1, for "continue" cards. */
  progress(p: P, s: S): number;
  mount(el: HTMLElement, ctx: BoardContext<P, S>): BoardController;
}

export const puzzleKey = (ritual: string, p: PuzzleBase) => `${ritual}:${p.id}@${p.v}`;

/** A puzzle's short display label, like "Easy · 07". */
export function puzzleLabel(p: PuzzleBase): string {
  const n = Number(p.id.slice(-3));
  return `${p.difficulty[0].toUpperCase()}${p.difficulty.slice(1)} · ${String(n).padStart(2, '0')}`;
}
