// The contract every ritual (puzzle type) implements. Adding a new ritual is:
// a solver, a verified bank in src/content/banks/, a view, and one entry in
// src/puzzles/registry.ts. Nothing else in the app needs to know its rules.

import type { ReturnMove } from './return-frame.ts';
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
  notesMode?: boolean;
  reducedMotion: boolean;
  /** Called after every change the player makes (autosave). */
  onChange(state: S, move?: ReturnMove): void;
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
  /**
   * Optional: a ritual with more than one board format (the Order's quick 6×6
   * and classic 9×9). Puzzles with the same variant follow on from each other.
   */
  variantOf?(p: P): string;
  /** Optional: the ordinary name of this particular puzzle's format, like "Quick Sudoku 6×6". */
  kindOf?(p: P): string;
}

/** The ordinary name of a puzzle's format, with its size where the ritual has more than one. */
export function kindLabel(r: Ritual<any, any>, p: PuzzleBase): string {
  return r.kindOf?.(p) ?? r.standard;
}

/** The controls worth listing on this device: a phone has no use for the keyboard line. */
export function controlsHere(controls: readonly string[]): string[] {
  const touch = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
  return touch ? controls.filter((t) => !t.startsWith('Keyboard')) : [...controls];
}

/** Which board format a puzzle uses within its ritual ('' when the ritual has only one). */
export function variantOf(r: Ritual<any, any>, p: PuzzleBase): string {
  return r.variantOf?.(p) ?? '';
}

export const puzzleKey = (ritual: string, p: PuzzleBase) => `${ritual}:${p.id}@${p.v}`;

/** A puzzle's short display label, like "Easy · 07". */
export function puzzleLabel(p: PuzzleBase): string {
  const n = Number(p.id.slice(-3));
  return `${p.difficulty[0].toUpperCase()}${p.difficulty.slice(1)} · ${String(n).padStart(2, '0')}`;
}
