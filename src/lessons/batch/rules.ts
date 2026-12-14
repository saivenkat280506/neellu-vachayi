/**
 * Pure simulation, 4-week evaluation, rupee formatting, and localStorage persistence
 * for BatchCall. Zero DOM, window, or three.js imports.
 */
import {
  SCENARIOS,
  type BatchScenario,
  type CheckOption,
  type DecisionId,
  type WeekSnapshot,
} from './cases';

export const BATCH_STORAGE_KEY = 'first-rupee:batch';

/** Subset of localStorage needed here, matching src/sim/save.ts. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type Verdict = 'best' | 'lucky' | 'suboptimal' | 'wrong';

export interface SavedBatchResult {
  caseId: string;
  checkedIds: string[];
  decision: DecisionId;
}

export interface BatchProgress {
  version: 1;
  currentIndex: number;
  showSummary: boolean;
  /** Draft check IDs per unresolved scenario so switching scenarios preserves clues. */
  drafts: Record<string, string[]>;
  results: Record<string, SavedBatchResult>;
}

export interface ScenarioEvaluation {
  caseId: string;
  decision: DecisionId;
  bestDecision: DecisionId;
  checkedIds: string[];
  checkDays: number;
  decisionDelayDays: number;
  totalDays: number;
  parDays: number;
  extraDays: number;
  totalCash: number;
  bestTotalCash: number;
  cashMissed: number;
  totalTrustDelta: number;
  totalReturns: number;
  weeks: readonly [WeekSnapshot, WeekSnapshot, WeekSnapshot, WeekSnapshot];
  summaryNote: string;
  verdict: Verdict;
  missedClues: string[];
}

export interface BatchSummary {
  totalCases: number;
  completedCount: number;
  exactCalls: number;
  proofVerifiedCalls: number;
  totalCash: number;
  maxPossibleCash: number;
  totalMissedCash: number;
  totalTrustDelta: number;
  totalReturns: number;
  totalDays: number;
  totalParDays: number;
}

const VALID_DECISIONS: ReadonlySet<string> = new Set<DecisionId>([
  'stop-batch',
  'fix-in-production',
  'ship-discount',
  'ship-as-is',
  'recall',
]);

const RUPEE_FORMAT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** Format whole Indian rupees cleanly, including negative amounts as "-₹18,000". */
export function formatRupees(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded < 0) return `-${RUPEE_FORMAT.format(Math.abs(rounded))}`;
  return RUPEE_FORMAT.format(rounded);
}

/** Format signed trust delta as "+3", "-5", or "0". */
export function formatSignedTrust(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

/** Look up all check options defined for a scenario. */
export function getChecksForScenario(scenario: BatchScenario): readonly CheckOption[] {
  return scenario.checks;
}

/** Filter and deduplicate check IDs against the valid options for the scenario. */
export function sanitizeCheckedIds(
  scenario: BatchScenario,
  checkedIds: readonly string[],
): string[] {
  const valid = new Set(scenario.checks.map((opt) => opt.id));
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of checkedIds) {
    if (valid.has(id) && !seen.has(id)) {
      seen.add(id);
      clean.push(id);
    }
  }
  return clean;
}

/** Total check days spent on a scenario. */
export function calculateCheckDays(
  scenario: BatchScenario,
  checkedIds: readonly string[],
): number {
  const cleanIds = sanitizeCheckedIds(scenario, checkedIds);
  const byId = new Map(scenario.checks.map((opt) => [opt.id, opt.days]));
  let total = 0;
  for (const id of cleanIds) {
    total += byId.get(id) ?? 0;
  }
  return total;
}

/** Return the checked IDs recorded so far for a scenario (resolved or in draft). */
export function getCheckedForScenario(progress: BatchProgress, caseId: string): string[] {
  const resolved = progress.results[caseId];
  if (resolved) return resolved.checkedIds;
  return progress.drafts[caseId] ?? [];
}

function sumOutcome(weeks: readonly WeekSnapshot[]): {
  cash: number;
  trust: number;
  returns: number;
} {
  let cash = 0;
  let trust = 0;
  let returns = 0;
  for (const w of weeks) {
    cash += w.cash;
    trust += w.trust;
    returns += w.returns;
  }
  return { cash, trust, returns };
}

/** Evaluate a player's batch decision and check trail over the next 4 weeks. */
export function evaluateScenario(
  scenario: BatchScenario,
  checkedIds: readonly string[],
  decision: DecisionId,
): ScenarioEvaluation {
  const cleanChecked = sanitizeCheckedIds(scenario, checkedIds);
  const checkedSet = new Set(cleanChecked);
  const checkDays = calculateCheckDays(scenario, cleanChecked);
  const chosenOutcome = scenario.outcomes[decision];
  const bestOutcome = scenario.outcomes[scenario.bestDecision];

  const chosenTotals = sumOutcome(chosenOutcome.weeks);
  const bestTotals = sumOutcome(bestOutcome.weeks);

  const missedClues: string[] = [];
  for (const crucialId of scenario.crucialChecks) {
    if (!checkedSet.has(crucialId)) {
      const finding = scenario.findings[crucialId];
      if (finding?.missedNote) {
        missedClues.push(finding.missedNote);
      } else {
        const opt = scenario.checks.find((item) => item.id === crucialId);
        if (opt) missedClues.push(`Skipped ${opt.label}.`);
      }
    }
  }

  const isBest = decision === scenario.bestDecision;
  let verdict: Verdict;
  if (isBest && missedClues.length === 0) {
    verdict = 'best';
  } else if (isBest) {
    verdict = 'lucky';
  } else if (chosenTotals.cash > 0 && chosenTotals.trust >= 0) {
    verdict = 'suboptimal';
  } else {
    verdict = 'wrong';
  }

  return {
    caseId: scenario.id,
    decision,
    bestDecision: scenario.bestDecision,
    checkedIds: cleanChecked,
    checkDays,
    decisionDelayDays: chosenOutcome.extraDays,
    totalDays: checkDays + chosenOutcome.extraDays,
    parDays: scenario.parDays,
    extraDays: Math.max(0, checkDays - scenario.parDays),
    totalCash: chosenTotals.cash,
    bestTotalCash: bestTotals.cash,
    cashMissed: Math.max(0, bestTotals.cash - chosenTotals.cash),
    totalTrustDelta: chosenTotals.trust,
    totalReturns: chosenTotals.returns,
    weeks: chosenOutcome.weeks,
    summaryNote: chosenOutcome.summaryNote,
    verdict,
    missedClues,
  };
}

/** Create a clean initial progress state. */
export function emptyProgress(): BatchProgress {
  return {
    version: 1,
    currentIndex: 0,
    showSummary: false,
    drafts: {},
    results: {},
  };
}

/** Record a check on an unresolved scenario. Immutable. */
export function recordCheck(
  scenarios: readonly BatchScenario[],
  progress: BatchProgress,
  caseId: string,
  checkId: string,
): BatchProgress {
  const scenario = scenarios.find((item) => item.id === caseId);
  if (!scenario || progress.results[caseId]) return progress;

  const baseIds = progress.drafts[caseId] ?? [];
  const nextIds = sanitizeCheckedIds(scenario, [...baseIds, checkId]);
  return {
    ...progress,
    drafts: {
      ...progress.drafts,
      [caseId]: nextIds,
    },
  };
}

/** Record the final batch decision for a scenario. Immutable; ignores resolved cases. */
export function submitDecision(
  scenarios: readonly BatchScenario[],
  progress: BatchProgress,
  caseId: string,
  decision: DecisionId,
): BatchProgress {
  const scenario = scenarios.find((item) => item.id === caseId);
  if (!scenario || progress.results[caseId]) return progress;

  const cleanIds = sanitizeCheckedIds(scenario, progress.drafts[caseId] ?? []);
  const nextDrafts = { ...progress.drafts };
  delete nextDrafts[caseId];

  return {
    ...progress,
    drafts: nextDrafts,
    results: {
      ...progress.results,
      [caseId]: {
        caseId,
        checkedIds: cleanIds,
        decision,
      },
    },
  };
}

/** Move to a specific scenario index (clamped safely) and toggle summary view. */
export function selectScenarioIndex(
  scenarios: readonly BatchScenario[],
  progress: BatchProgress,
  index: number,
  showSummary = false,
): BatchProgress {
  const maxIndex = Math.max(0, scenarios.length - 1);
  const clamped = Math.min(Math.max(0, Math.floor(index)), maxIndex);
  return {
    ...progress,
    currentIndex: clamped,
    showSummary,
  };
}

/** Aggregate 4-week cash, trust, returns, and days across all decided scenarios. */
export function summarizeProgress(
  scenarios: readonly BatchScenario[],
  progress: BatchProgress,
): BatchSummary {
  let completedCount = 0;
  let exactCalls = 0;
  let proofVerifiedCalls = 0;
  let totalCash = 0;
  let maxPossibleCash = 0;
  let totalMissedCash = 0;
  let totalTrustDelta = 0;
  let totalReturns = 0;
  let totalDays = 0;
  let totalParDays = 0;

  for (const scenario of scenarios) {
    const saved = progress.results[scenario.id];
    if (!saved) continue;
    const ev = evaluateScenario(scenario, saved.checkedIds, saved.decision);
    completedCount += 1;
    if (ev.decision === ev.bestDecision) exactCalls += 1;
    if (ev.verdict === 'best') proofVerifiedCalls += 1;
    totalCash += ev.totalCash;
    maxPossibleCash += ev.bestTotalCash;
    totalMissedCash += ev.cashMissed;
    totalTrustDelta += ev.totalTrustDelta;
    totalReturns += ev.totalReturns;
    totalDays += ev.totalDays;
    totalParDays += ev.parDays;
  }

  return {
    totalCases: scenarios.length,
    completedCount,
    exactCalls,
    proofVerifiedCalls,
    totalCash,
    maxPossibleCash,
    totalMissedCash,
    totalTrustDelta,
    totalReturns,
    totalDays,
    totalParDays,
  };
}

/** Parse and strictly validate serialized BatchCall progress. */
export function parseProgress(
  text: string | null,
  scenarios: readonly BatchScenario[] = SCENARIOS,
): BatchProgress {
  const fallback = emptyProgress();
  if (!text) return fallback;

  try {
    const raw = JSON.parse(text) as Partial<BatchProgress> | null;
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return fallback;

    const byId = new Map(scenarios.map((item) => [item.id, item]));
    const cleanResults: Record<string, SavedBatchResult> = {};

    if (raw.results && typeof raw.results === 'object' && !Array.isArray(raw.results)) {
      for (const [key, entry] of Object.entries(raw.results)) {
        const scenario = byId.get(key);
        if (!scenario || !entry || typeof entry !== 'object') continue;
        const candidate = entry as Partial<SavedBatchResult>;
        if (typeof candidate.decision !== 'string' || !VALID_DECISIONS.has(candidate.decision)) {
          continue;
        }
        const rawChecked = Array.isArray(candidate.checkedIds)
          ? candidate.checkedIds.filter((id): id is string => typeof id === 'string')
          : [];
        cleanResults[key] = {
          caseId: key,
          checkedIds: sanitizeCheckedIds(scenario, rawChecked),
          decision: candidate.decision as DecisionId,
        };
      }
    }

    const cleanDrafts: Record<string, string[]> = {};
    if (raw.drafts && typeof raw.drafts === 'object' && !Array.isArray(raw.drafts)) {
      for (const [key, ids] of Object.entries(raw.drafts)) {
        const scenario = byId.get(key);
        if (!scenario || cleanResults[key] || !Array.isArray(ids)) continue;
        const rawIds = ids.filter((id): id is string => typeof id === 'string');
        const sanitized = sanitizeCheckedIds(scenario, rawIds);
        if (sanitized.length > 0) cleanDrafts[key] = sanitized;
      }
    }

    const maxIndex = Math.max(0, scenarios.length - 1);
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
  scenarios: readonly BatchScenario[] = SCENARIOS,
): BatchProgress {
  if (!store) return emptyProgress();
  try {
    return parseProgress(store.getItem(BATCH_STORAGE_KEY), scenarios);
  } catch {
    return emptyProgress();
  }
}

/** Persist progress safely to storage; returns false if storage is unavailable or fails. */
export function saveProgress(store: Store | null, progress: BatchProgress): boolean {
  if (!store) return false;
  try {
    store.setItem(BATCH_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** Clear saved BatchCall progress safely; returns false if storage throws or is absent. */
export function clearProgress(store: Store | null): boolean {
  if (!store) return false;
  try {
    store.removeItem(BATCH_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
