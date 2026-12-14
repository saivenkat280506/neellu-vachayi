/**
 * Pure simulation, evaluation, rupee formatting, and localStorage persistence
 * for ReturnsDesk. Zero DOM, window, or three.js imports.
 */
import {
  CASES,
  INSPECTIONS,
  type DecisionId,
  type InspectionOption,
  type ReturnCase,
} from './cases';

export const RETURNS_STORAGE_KEY = 'first-rupee:returns';

/** Subset of localStorage needed here, matching src/sim/save.ts. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type Verdict = 'best' | 'lucky' | 'suboptimal' | 'wrong';

export interface SavedCaseResult {
  caseId: string;
  inspectedIds: string[];
  decision: DecisionId;
}

export interface ReturnsProgress {
  version: 1;
  currentIndex: number;
  showSummary: boolean;
  /** Draft inspection IDs per unresolved case so peeking at another case keeps clues. */
  drafts: Record<string, string[]>;
  results: Record<string, SavedCaseResult>;
}

export interface CaseEvaluation {
  caseId: string;
  decision: DecisionId;
  bestDecision: DecisionId;
  inspectedIds: string[];
  minutesSpent: number;
  parMinutes: number;
  extraMinutes: number;
  moneyRecovered: number;
  bestMoneyRecovered: number;
  moneyMissed: number;
  verdict: Verdict;
  outcomeNote: string;
  missedClues: string[];
}

export interface DeskSummary {
  totalCases: number;
  completedCount: number;
  exactCalls: number;
  proofVerifiedCalls: number;
  totalRecovered: number;
  maxPossibleRecovered: number;
  totalMissedMoney: number;
  totalMinutes: number;
  totalParMinutes: number;
}

const VALID_DECISIONS: ReadonlySet<string> = new Set<DecisionId>([
  'restock',
  'repair',
  'open-box',
  'supplier',
  'recycle',
  'reject',
]);

const RUPEE_FORMAT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** Format whole Indian rupees cleanly, including negative losses as "-₹150". */
export function formatRupees(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded < 0) return `-${RUPEE_FORMAT.format(Math.abs(rounded))}`;
  return RUPEE_FORMAT.format(rounded);
}

/** Look up all inspection options defined for a case's product. */
export function getInspectionsForCase(returnCase: ReturnCase): readonly InspectionOption[] {
  return INSPECTIONS[returnCase.product];
}

/** Filter and deduplicate inspection IDs against the valid options for the case. */
export function sanitizeInspectedIds(
  returnCase: ReturnCase,
  inspectedIds: readonly string[],
): string[] {
  const valid = new Set(getInspectionsForCase(returnCase).map((opt) => opt.id));
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of inspectedIds) {
    if (valid.has(id) && !seen.has(id)) {
      seen.add(id);
      clean.push(id);
    }
  }
  return clean;
}

/** Total inspection minutes spent on a case. */
export function calculateInspectionMinutes(
  returnCase: ReturnCase,
  inspectedIds: readonly string[],
): number {
  const cleanIds = sanitizeInspectedIds(returnCase, inspectedIds);
  const byId = new Map(getInspectionsForCase(returnCase).map((opt) => [opt.id, opt.minutes]));
  let total = 0;
  for (const id of cleanIds) {
    total += byId.get(id) ?? 0;
  }
  return total;
}

/** Return the inspected IDs recorded so far for a case (resolved or in draft). */
export function getInspectedForCase(progress: ReturnsProgress, caseId: string): string[] {
  const resolved = progress.results[caseId];
  if (resolved) return resolved.inspectedIds;
  return progress.drafts[caseId] ?? [];
}

/** Evaluate a player's decision and inspection trail for a single return case. */
export function evaluateCase(
  returnCase: ReturnCase,
  inspectedIds: readonly string[],
  decision: DecisionId,
): CaseEvaluation {
  const cleanInspected = sanitizeInspectedIds(returnCase, inspectedIds);
  const inspectedSet = new Set(cleanInspected);
  const minutesSpent = calculateInspectionMinutes(returnCase, cleanInspected);
  const chosenOutcome = returnCase.outcomes[decision];
  const bestOutcome = returnCase.outcomes[returnCase.bestDecision];

  const missedClues: string[] = [];
  for (const crucialId of returnCase.crucialInspections) {
    if (!inspectedSet.has(crucialId)) {
      const finding = returnCase.findings[crucialId];
      if (finding?.missedNote) {
        missedClues.push(finding.missedNote);
      } else {
        const option = getInspectionsForCase(returnCase).find((opt) => opt.id === crucialId);
        if (option) missedClues.push(`Skipped ${option.label}.`);
      }
    }
  }

  const isBest = decision === returnCase.bestDecision;
  let verdict: Verdict;
  if (isBest && missedClues.length === 0) {
    verdict = 'best';
  } else if (isBest) {
    verdict = 'lucky';
  } else if (chosenOutcome.recovered > 0) {
    verdict = 'suboptimal';
  } else {
    verdict = 'wrong';
  }

  return {
    caseId: returnCase.id,
    decision,
    bestDecision: returnCase.bestDecision,
    inspectedIds: cleanInspected,
    minutesSpent,
    parMinutes: returnCase.parMinutes,
    extraMinutes: Math.max(0, minutesSpent - returnCase.parMinutes),
    moneyRecovered: chosenOutcome.recovered,
    bestMoneyRecovered: bestOutcome.recovered,
    moneyMissed: Math.max(0, bestOutcome.recovered - chosenOutcome.recovered),
    verdict,
    outcomeNote: chosenOutcome.note,
    missedClues,
  };
}

/** Create a clean initial progress state. */
export function emptyProgress(): ReturnsProgress {
  return {
    version: 1,
    currentIndex: 0,
    showSummary: false,
    drafts: {},
    results: {},
  };
}

/** Record an inspection on an unresolved case. Immutable. */
export function recordInspection(
  cases: readonly ReturnCase[],
  progress: ReturnsProgress,
  caseId: string,
  inspectionId: string,
): ReturnsProgress {
  const returnCase = cases.find((item) => item.id === caseId);
  if (!returnCase || progress.results[caseId]) return progress;

  const baseIds = progress.drafts[caseId] ?? [];
  const nextIds = sanitizeInspectedIds(returnCase, [...baseIds, inspectionId]);
  return {
    ...progress,
    drafts: {
      ...progress.drafts,
      [caseId]: nextIds,
    },
  };
}

/** Record the final decision for a case. Immutable; ignores invalid or already-resolved cases. */
export function submitDecision(
  cases: readonly ReturnCase[],
  progress: ReturnsProgress,
  caseId: string,
  decision: DecisionId,
): ReturnsProgress {
  const returnCase = cases.find((item) => item.id === caseId);
  if (!returnCase || progress.results[caseId]) return progress;

  const cleanIds = sanitizeInspectedIds(returnCase, progress.drafts[caseId] ?? []);
  const nextDrafts = { ...progress.drafts };
  delete nextDrafts[caseId];

  return {
    ...progress,
    drafts: nextDrafts,
    results: {
      ...progress.results,
      [caseId]: {
        caseId,
        inspectedIds: cleanIds,
        decision,
      },
    },
  };
}

/** Move to a specific case index (clamped safely) and toggle summary view. */
export function selectCaseIndex(
  cases: readonly ReturnCase[],
  progress: ReturnsProgress,
  index: number,
  showSummary = false,
): ReturnsProgress {
  const maxIndex = Math.max(0, cases.length - 1);
  const clamped = Math.min(Math.max(0, Math.floor(index)), maxIndex);
  return {
    ...progress,
    currentIndex: clamped,
    showSummary,
  };
}

/** Aggregate recovery, time, and accuracy totals across all decided cases. */
export function summarizeProgress(
  cases: readonly ReturnCase[],
  progress: ReturnsProgress,
): DeskSummary {
  let completedCount = 0;
  let exactCalls = 0;
  let proofVerifiedCalls = 0;
  let totalRecovered = 0;
  let maxPossibleRecovered = 0;
  let totalMissedMoney = 0;
  let totalMinutes = 0;
  let totalParMinutes = 0;

  for (const returnCase of cases) {
    const saved = progress.results[returnCase.id];
    if (!saved) continue;
    const evaluation = evaluateCase(returnCase, saved.inspectedIds, saved.decision);
    completedCount += 1;
    if (evaluation.decision === evaluation.bestDecision) exactCalls += 1;
    if (evaluation.verdict === 'best') proofVerifiedCalls += 1;
    totalRecovered += evaluation.moneyRecovered;
    maxPossibleRecovered += evaluation.bestMoneyRecovered;
    totalMissedMoney += evaluation.moneyMissed;
    totalMinutes += evaluation.minutesSpent;
    totalParMinutes += evaluation.parMinutes;
  }

  return {
    totalCases: cases.length,
    completedCount,
    exactCalls,
    proofVerifiedCalls,
    totalRecovered,
    maxPossibleRecovered,
    totalMissedMoney,
    totalMinutes,
    totalParMinutes,
  };
}

/** Parse and strictly validate serialized ReturnsDesk progress. */
export function parseProgress(
  text: string | null,
  cases: readonly ReturnCase[] = CASES,
): ReturnsProgress {
  const fallback = emptyProgress();
  if (!text) return fallback;

  try {
    const raw = JSON.parse(text) as Partial<ReturnsProgress> | null;
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return fallback;

    const caseById = new Map(cases.map((item) => [item.id, item]));
    const cleanResults: Record<string, SavedCaseResult> = {};

    if (raw.results && typeof raw.results === 'object' && !Array.isArray(raw.results)) {
      for (const [key, entry] of Object.entries(raw.results)) {
        const returnCase = caseById.get(key);
        if (!returnCase || !entry || typeof entry !== 'object') continue;
        const candidate = entry as Partial<SavedCaseResult>;
        if (typeof candidate.decision !== 'string' || !VALID_DECISIONS.has(candidate.decision)) {
          continue;
        }
        const rawInspected = Array.isArray(candidate.inspectedIds)
          ? candidate.inspectedIds.filter((id): id is string => typeof id === 'string')
          : [];
        cleanResults[key] = {
          caseId: key,
          inspectedIds: sanitizeInspectedIds(returnCase, rawInspected),
          decision: candidate.decision as DecisionId,
        };
      }
    }

    const cleanDrafts: Record<string, string[]> = {};
    if (raw.drafts && typeof raw.drafts === 'object' && !Array.isArray(raw.drafts)) {
      for (const [key, ids] of Object.entries(raw.drafts)) {
        const returnCase = caseById.get(key);
        if (!returnCase || cleanResults[key] || !Array.isArray(ids)) continue;
        const rawIds = ids.filter((id): id is string => typeof id === 'string');
        const sanitized = sanitizeInspectedIds(returnCase, rawIds);
        if (sanitized.length > 0) cleanDrafts[key] = sanitized;
      }
    }

    const maxIndex = Math.max(0, cases.length - 1);
    const rawIndex =
      typeof raw.currentIndex === 'number' && Number.isFinite(raw.currentIndex)
        ? Math.floor(raw.currentIndex)
        : 0;
    const currentIndex = Math.min(Math.max(0, rawIndex), maxIndex);

    return {
      version: 1,
      currentIndex,
      showSummary: raw.showSummary === true,
      drafts: cleanDrafts,
      results: cleanResults,
    };
  } catch {
    return fallback;
  }
}

/** Load progress safely from storage; returns fresh state when blocked or damaged. */
export function loadProgress(
  store: Store | null,
  cases: readonly ReturnCase[] = CASES,
): ReturnsProgress {
  if (!store) return emptyProgress();
  try {
    return parseProgress(store.getItem(RETURNS_STORAGE_KEY), cases);
  } catch {
    return emptyProgress();
  }
}

/** Persist progress safely to storage; returns false if storage is unavailable or fails. */
export function saveProgress(store: Store | null, progress: ReturnsProgress): boolean {
  if (!store) return false;
  try {
    store.setItem(RETURNS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** Clear saved ReturnsDesk progress safely; returns false if storage throws or is absent. */
export function clearProgress(store: Store | null): boolean {
  if (!store) return false;
  try {
    store.removeItem(RETURNS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
