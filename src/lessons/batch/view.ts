/**
 * BatchCall interactive view.
 *
 * All visible strings go through textContent only (never innerHTML).
 * Keyboard usable, mobile-safe at 375px, and saves progress safely.
 */
import './batch.css';
import {
  DECISIONS,
  SCENARIOS,
  type BatchScenario,
  type DecisionId,
} from './cases';
import {
  BATCH_STORAGE_KEY,
  calculateCheckDays,
  clearProgress,
  emptyProgress,
  evaluateScenario,
  formatRupees,
  formatSignedTrust,
  getCheckedForScenario,
  getChecksForScenario,
  loadProgress,
  recordCheck,
  saveProgress,
  selectScenarioIndex,
  submitDecision,
  summarizeProgress,
  type BatchProgress,
  type Store,
  type Verdict,
} from './rules';

type FocusGoal =
  | 'none'
  | 'case-title'
  | 'debrief-title'
  | 'summary-title'
  | 'rulebook-close'
  | 'rulebook-toggle'
  | 'next-check'
  | 'confirm-reset'
  | 'start-over';

const VERDICT_HEADING: Record<Verdict, string> = {
  best: 'Spot on',
  lucky: 'Right call, skipped proof',
  suboptimal: 'Safe, left cash on table',
  wrong: 'Costly call',
};

const DECISION_LABEL: Record<DecisionId, string> = {
  'stop-batch': 'Stop the batch',
  'fix-in-production': 'Fix in production',
  'ship-discount': 'Ship with discount',
  'ship-as-is': 'Ship as is',
  recall: 'Recall & replace',
};

function getSafeStorage(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createButton(className: string, text: string): HTMLButtonElement {
  const button = createEl('button', className, text);
  button.type = 'button';
  return button;
}

/**
 * Mount the BatchCall lesson inside `container`.
 * Callers can tear it down cleanly via `dispose()`.
 */
export function openBatchCall(
  container: HTMLElement,
  onExit: () => void,
): { dispose(): void } {
  const store = getSafeStorage();
  let progress: BatchProgress = loadProgress(store, SCENARIOS);
  let storageOk = store !== null;
  let rulesOpen = false;
  let confirmingReset = false;
  let disposed = false;

  const root = createEl('section', 'bc');
  root.setAttribute('aria-labelledby', 'bc-desk-title');
  container.appendChild(root);

  function persist(next: BatchProgress): void {
    progress = next;
    storageOk = saveProgress(store, next);
  }

  function exit(): void {
    if (disposed) return;
    dispose();
    onExit();
  }

  function renderRulebook(): HTMLElement {
    const panel = createEl('section', 'bc-rulebook');
    panel.id = 'bc-rulebook';
    panel.setAttribute('aria-label', 'Invented example rules for batch decisions');

    const head = createEl('div', 'bc-rulebook__head');
    head.append(createEl('h2', 'bc-rulebook__title', 'Example Batch Call Guide'));
    const closeBtn = createButton('bc-mini-btn', 'Close (Esc)');
    closeBtn.dataset.focus = 'rulebook-close';
    closeBtn.addEventListener('click', () => {
      rulesOpen = false;
      render('rulebook-toggle');
    });
    head.append(closeBtn);

    const intro = createEl(
      'p',
      'bc-section__help',
      `Invented example figures for learning (saved under ${BATCH_STORAGE_KEY} when storage is allowed).`,
    );

    const list = createEl('ul', 'bc-rulebook__list');
    for (const dec of DECISIONS) {
      const item = createEl('li', 'bc-rulebook__row');
      item.append(
        createEl('strong', '', `${dec.label}: `),
        createEl('span', '', dec.ruleSummary),
      );
      list.append(item);
    }

    panel.append(head, intro, list);
    return panel;
  }

  function renderTopHeader(): HTMLElement[] {
    const bar = createEl('div', 'bc-bar');
    const backBtn = createButton('bc-btn bc-btn--ghost', '← Back to lessons');
    backBtn.addEventListener('click', exit);

    const actions = createEl('div', 'bc-bar__actions');
    const rulesBtn = createButton('bc-btn bc-btn--ghost', 'Decision guide');
    rulesBtn.setAttribute('aria-expanded', String(rulesOpen));
    if (rulesOpen) rulesBtn.setAttribute('aria-controls', 'bc-rulebook');
    rulesBtn.dataset.focus = 'rulebook-toggle';
    rulesBtn.addEventListener('click', () => {
      rulesOpen = !rulesOpen;
      render(rulesOpen ? 'rulebook-close' : 'rulebook-toggle');
    });

    const summaryBtn = createButton(
      'bc-btn bc-btn--ghost',
      progress.showSummary ? 'Back to scenario' : '4-week summary',
    );
    summaryBtn.setAttribute('aria-pressed', String(progress.showSummary));
    summaryBtn.addEventListener('click', () => {
      confirmingReset = false;
      const nextSummary = !progress.showSummary;
      persist(selectScenarioIndex(SCENARIOS, progress, progress.currentIndex, nextSummary));
      render(nextSummary ? 'summary-title' : 'case-title');
    });

    actions.append(rulesBtn, summaryBtn);
    bar.append(backBtn, actions);

    const head = createEl('header', 'bc-head');
    const eyebrow = createEl('p', 'bc-eyebrow', 'Direct Lesson · Production Defects');
    const title = createEl('h1', 'bc-title', 'BatchCall');
    title.id = 'bc-desk-title';
    const notice = createEl(
      'p',
      'bc-notice',
      'Invented figures notice: all batch sizes, rupee costs, 4-week cash/trust numbers, and return counts here are invented training examples.',
    );
    notice.setAttribute('role', 'note');
    head.append(eyebrow, title, notice);

    if (!storageOk) {
      head.append(
        createEl(
          'p',
          'bc-save-warn',
          'Progress could not be saved because browser storage is unavailable.',
        ),
      );
    }

    const summary = summarizeProgress(SCENARIOS, progress);
    const stats = createEl('div', 'bc-stats');
    stats.setAttribute('aria-label', 'BatchCall totals');

    const statItems: Array<{ label: string; value: string; negative?: boolean }> = [
      { label: 'Scenarios', value: `${summary.completedCount} / ${summary.totalCases}` },
      {
        label: '4-wk cash',
        value: formatRupees(summary.totalCash),
        negative: summary.totalCash < 0,
      },
      {
        label: 'Trust Δ',
        value: formatSignedTrust(summary.totalTrustDelta),
        negative: summary.totalTrustDelta < 0,
      },
      { label: 'Returns', value: `${summary.totalReturns}` },
    ];

    for (const item of statItems) {
      const box = createEl('div', 'bc-stat');
      box.append(
        createEl('span', 'bc-stat__label', item.label),
        createEl(
          'span',
          `bc-stat__val${item.negative ? ' bc-stat__val--neg' : ''}`,
          item.value,
        ),
      );
      stats.append(box);
    }

    const blocks: HTMLElement[] = [bar, head, stats];
    if (rulesOpen) blocks.push(renderRulebook());
    return blocks;
  }

  function renderStepper(): HTMLElement {
    const nav = createEl('nav', 'bc-stepper');
    nav.setAttribute('aria-label', 'Scenarios 1 to 8');

    SCENARIOS.forEach((scenario, idx) => {
      const saved = progress.results[scenario.id];
      const ev = saved ? evaluateScenario(scenario, saved.checkedIds, saved.decision) : null;
      const verdictClass = ev ? ` bc-step--${ev.verdict}` : '';
      const btn = createButton(`bc-step${verdictClass}`, String(scenario.number).padStart(2, '0'));
      const statusLabel = ev ? VERDICT_HEADING[ev.verdict] : 'Pending';
      btn.setAttribute(
        'aria-label',
        `Scenario ${scenario.number}: ${scenario.productName} — ${statusLabel}`,
      );
      if (!progress.showSummary && idx === progress.currentIndex) {
        btn.setAttribute('aria-current', 'step');
      }
      btn.addEventListener('click', () => {
        confirmingReset = false;
        persist(selectScenarioIndex(SCENARIOS, progress, idx, false));
        render('case-title');
      });
      nav.append(btn);
    });

    return nav;
  }

  function renderDebrief(
    scenario: BatchScenario,
    checkedIds: string[],
    decision: DecisionId,
  ): HTMLElement {
    const res = evaluateScenario(scenario, checkedIds, decision);
    const debrief = createEl('section', `bc-debrief bc-debrief--${res.verdict}`);
    debrief.setAttribute('aria-live', 'polite');

    const title = createEl(
      'h3',
      'bc-debrief__title',
      `4-Week Outcome · ${VERDICT_HEADING[res.verdict]}`,
    );
    title.tabIndex = -1;
    title.dataset.focus = 'debrief-title';

    const figs = createEl('div', 'bc-debrief__figs');
    const figRows = [
      { key: '4-wk cash', val: formatRupees(res.totalCash) },
      { key: 'Trust Δ', val: formatSignedTrust(res.totalTrustDelta) },
      { key: '4-wk returns', val: `${res.totalReturns} units` },
      {
        key: 'Time total',
        val: `${res.totalDays}d (${res.checkDays}d checks + ${res.decisionDelayDays}d call)`,
      },
    ];
    for (const row of figRows) {
      const cell = createEl('div', 'bc-debrief__fig');
      cell.append(
        createEl('span', 'bc-debrief__k', row.key),
        createEl('span', 'bc-debrief__v', row.val),
      );
      figs.append(cell);
    }

    const note = createEl(
      'p',
      'bc-debrief__note',
      `Money effect: ${formatRupees(res.totalCash)} over four weeks. Why: ${res.summaryNote}`,
    );

    const weeksHead = createEl('h4', 'bc-weeks-head', 'Next 4 weeks — what happened and why');
    const weeksGrid = createEl('div', 'bc-weeks');
    for (const w of res.weeks) {
      const card = createEl('div', 'bc-week');
      const top = createEl('div', 'bc-week__top');
      top.append(
        createEl('span', '', `Week ${w.week}`),
        createEl(
          'span',
          'bc-week__metrics',
          `${formatRupees(w.cash)} · Trust ${formatSignedTrust(w.trust)} · ${w.returns} ret`,
        ),
      );
      card.append(top, createEl('p', 'bc-week__note', w.note));
      weeksGrid.append(card);
    }

    const missedBox = createEl('div', 'bc-missed');
    missedBox.append(createEl('h4', 'bc-missed__head', 'Checks & opportunity'));
    const missedList = createEl('ul', 'bc-missed__list');

    if (res.cashMissed > 0) {
      missedList.append(
        createEl(
          'li',
          '',
          `Left ${formatRupees(res.cashMissed)} on the table vs "${DECISION_LABEL[res.bestDecision]}" (${formatRupees(res.bestTotalCash)}).`,
        ),
      );
    }
    for (const clue of res.missedClues) {
      missedList.append(createEl('li', '', clue));
    }
    if (res.missedClues.length === 0 && res.cashMissed === 0) {
      const msg =
        res.extraDays > 0
          ? `Verified all crucial proof (+${res.extraDays}d extra check time over ${res.parDays}d par).`
          : 'All crucial checks verified right on par days.';
      missedList.append(createEl('li', '', msg));
    }
    missedBox.append(missedList);

    const takeaway = createEl('p', 'bc-takeaway', `Lesson: ${scenario.takeaway}`);

    const nextRow = createEl('div', 'bc-debrief__next');
    if (progress.currentIndex < SCENARIOS.length - 1) {
      const nextBtn = createButton('bc-btn bc-btn--primary', 'Next scenario →');
      nextBtn.addEventListener('click', () => {
        persist(selectScenarioIndex(SCENARIOS, progress, progress.currentIndex + 1, false));
        render('case-title');
      });
      nextRow.append(nextBtn);
    } else {
      const sumBtn = createButton('bc-btn bc-btn--primary', 'View 4-week summary →');
      sumBtn.addEventListener('click', () => {
        persist(selectScenarioIndex(SCENARIOS, progress, progress.currentIndex, true));
        render('summary-title');
      });
      nextRow.append(sumBtn);
    }

    debrief.append(title, figs, note, weeksHead, weeksGrid, missedBox, takeaway, nextRow);
    return debrief;
  }

  function renderScenarioCard(scenario: BatchScenario): HTMLElement {
    const saved = progress.results[scenario.id];
    const checkedIds = getCheckedForScenario(progress, scenario.id);
    const checkedSet = new Set(checkedIds);
    const checkDays = calculateCheckDays(scenario, checkedIds);
    const checks = getChecksForScenario(scenario);

    const card = createEl('article', 'bc-card');

    const top = createEl('div', 'bc-case-top');
    top.append(
      createEl('p', 'bc-case-kicker', `Scenario ${scenario.number} of ${SCENARIOS.length}`),
    );
    const navBtns = createEl('div', 'bc-case-nav');
    const prevBtn = createButton('bc-mini-btn', '← Prev');
    prevBtn.disabled = progress.currentIndex === 0;
    prevBtn.addEventListener('click', () => {
      persist(selectScenarioIndex(SCENARIOS, progress, progress.currentIndex - 1, false));
      render('case-title');
    });
    const nextBtn = createButton('bc-mini-btn', 'Next →');
    nextBtn.disabled = progress.currentIndex >= SCENARIOS.length - 1;
    nextBtn.addEventListener('click', () => {
      persist(selectScenarioIndex(SCENARIOS, progress, progress.currentIndex + 1, false));
      render('case-title');
    });
    navBtns.append(prevBtn, nextBtn);
    top.append(navBtns);

    const caseTitle = createEl('h2', 'bc-case-title', scenario.productName);
    caseTitle.tabIndex = -1;
    caseTitle.dataset.focus = 'case-title';

    const meta = createEl('div', 'bc-meta');
    meta.append(
      createEl('span', '', `Batch ${scenario.batchSize} units`),
      createEl('span', '', `Unit price ${formatRupees(scenario.unitPrice)}`),
      createEl('span', '', `Par checks ${scenario.parDays}d`),
    );

    const report = createEl('div', 'bc-report');
    report.append(
      createEl('p', 'bc-report__title', `Reported issue: ${scenario.complaintTitle}`),
      createEl('p', 'bc-report__msg', scenario.complaintsText),
      createEl('p', 'bc-report__data', scenario.initialTestData),
    );

    const checkSec = createEl('section', 'bc-section');
    const checkHead = createEl('div', 'bc-section__head');
    checkHead.append(
      createEl('h3', 'bc-section__title', '1. Choose checks'),
      createEl('span', 'bc-section__time', `Check time: ${checkDays} days`),
    );
    checkSec.append(checkHead);

    if (!saved) {
      checkSec.append(
        createEl(
          'p',
          'bc-section__help',
          'Each check costs days on the line. Press 1–3 or click to run checks before deciding.',
        ),
      );
    }

    const checkList = createEl('ul', 'bc-check-list');
    let markedNextCheck = false;
    checks.forEach((opt, i) => {
      const done = checkedSet.has(opt.id);
      const li = createEl('li', `bc-check-item${done ? ' is-done' : ''}`);
      const btn = createButton('bc-check-btn', '');
      btn.disabled = done || Boolean(saved);
      btn.setAttribute('aria-pressed', String(done));
      if (!done && !saved && !markedNextCheck) {
        btn.dataset.focus = 'next-check';
        markedNextCheck = true;
      }

      const left = createEl('span', 'bc-check-btn__left');
      left.append(createEl('span', 'bc-key', String(i + 1)));
      const textWrap = createEl('span', 'bc-check-btn__text');
      textWrap.append(
        createEl('span', 'bc-check-btn__label', opt.label),
        createEl('span', 'bc-check-btn__hint', opt.hint),
      );
      left.append(textWrap);

      const cost = createEl(
        'span',
        'bc-cost',
        done ? `Done · ${opt.days}d` : `+${opt.days}d`,
      );
      btn.append(left, cost);

      btn.addEventListener('click', () => {
        persist(recordCheck(SCENARIOS, progress, scenario.id, opt.id));
        render('next-check');
      });

      li.append(btn);
      if (done) {
        const finding = scenario.findings[opt.id];
        if (finding) {
          li.append(createEl('p', 'bc-finding', `Test finding: ${finding.summary}`));
        }
      }
      checkList.append(li);
    });
    checkSec.append(checkList);

    card.append(top, caseTitle, meta, report, checkSec);

    if (saved) {
      card.append(renderDebrief(scenario, saved.checkedIds, saved.decision));
    } else {
      const decSec = createEl('section', 'bc-section');
      decSec.append(
        createEl('h3', 'bc-section__title', '2. Make your batch call'),
        createEl(
          'p',
          'bc-section__help',
          'Decide how to handle the factory batch and see the 4-week impact.',
        ),
      );
      const decGrid = createEl('div', 'bc-decisions');
      for (const dec of DECISIONS) {
        const decBtn = createButton('bc-decision-btn', '');
        if (!markedNextCheck && dec.id === 'stop-batch') {
          decBtn.dataset.focus = 'next-check';
        }
        decBtn.append(
          createEl('span', 'bc-decision-btn__title', dec.label),
          createEl('span', 'bc-decision-btn__hint', dec.buttonHint),
        );
        decBtn.addEventListener('click', () => {
          persist(submitDecision(SCENARIOS, progress, scenario.id, dec.id));
          render('debrief-title');
        });
        decGrid.append(decBtn);
      }
      decSec.append(decGrid);
      card.append(decSec);
    }

    return card;
  }

  function renderSummaryView(): HTMLElement {
    const summary = summarizeProgress(SCENARIOS, progress);
    const card = createEl('section', 'bc-card');

    const title = createEl('h2', 'bc-case-title', '4-Week Shift Summary');
    title.tabIndex = -1;
    title.dataset.focus = 'summary-title';

    const sub = createEl(
      'p',
      'bc-section__help',
      `Completed ${summary.completedCount} of ${summary.totalCases} invented batch scenarios.`,
    );
    const learning = createEl(
      'p',
      'bc-section__help',
      'What you learned: check defects before deciding. Compare the cost of fixing, discounting, stopping or recalling the batch with the effects on customer trust and future returns.',
    );

    const grid = createEl('div', 'bc-summary-grid');
    const summaryCards = [
      {
        label: '4-wk cash',
        val: `${formatRupees(summary.totalCash)} / ${formatRupees(summary.maxPossibleCash)}`,
      },
      { label: 'Trust Δ', val: formatSignedTrust(summary.totalTrustDelta) },
      { label: '4-wk returns', val: `${summary.totalReturns} units` },
      { label: 'Verified best', val: `${summary.proofVerifiedCalls} / ${summary.totalCases}` },
    ];
    for (const item of summaryCards) {
      const box = createEl('div', 'bc-stat');
      box.append(
        createEl('span', 'bc-stat__label', item.label),
        createEl('span', 'bc-stat__val', item.val),
      );
      grid.append(box);
    }

    const list = createEl('ul', 'bc-summary-list');
    SCENARIOS.forEach((scenario, idx) => {
      const row = createEl('li', 'bc-summary-row');
      const info = createEl('div', 'bc-summary-row__info');
      const saved = progress.results[scenario.id];
      const titleText = `#${String(scenario.number).padStart(2, '0')} · ${scenario.productName} — ${scenario.complaintTitle}`;
      info.append(createEl('p', 'bc-summary-row__title', titleText));

      if (saved) {
        const res = evaluateScenario(scenario, saved.checkedIds, saved.decision);
        info.append(
          createEl(
            'p',
            'bc-summary-row__sub',
            `${VERDICT_HEADING[res.verdict]} · ${DECISION_LABEL[res.decision]} · ${formatRupees(res.totalCash)} · Trust ${formatSignedTrust(res.totalTrustDelta)} · ${res.totalReturns} ret · ${res.totalDays}d`,
          ),
        );
      } else {
        info.append(createEl('p', 'bc-summary-row__sub', 'Not yet decided'));
      }

      const openBtn = createButton('bc-mini-btn', saved ? 'Review' : 'Open');
      openBtn.addEventListener('click', () => {
        confirmingReset = false;
        persist(selectScenarioIndex(SCENARIOS, progress, idx, false));
        render('case-title');
      });

      row.append(info, openBtn);
      list.append(row);
    });

    const actions = createEl('div', 'bc-summary-actions');
    const backBtn = createButton('bc-btn bc-btn--primary', 'Back to scenarios');
    backBtn.addEventListener('click', () => {
      confirmingReset = false;
      persist(selectScenarioIndex(SCENARIOS, progress, progress.currentIndex, false));
      render('case-title');
    });
    actions.append(backBtn);

    if (confirmingReset) {
      const confirmBtn = createButton('bc-btn bc-btn--danger', 'Confirm reset');
      confirmBtn.dataset.focus = 'confirm-reset';
      confirmBtn.addEventListener('click', () => {
        confirmingReset = false;
        clearProgress(store);
        progress = emptyProgress();
        storageOk = saveProgress(store, progress);
        render('case-title');
      });

      const cancelBtn = createButton('bc-btn', 'Cancel');
      cancelBtn.addEventListener('click', () => {
        confirmingReset = false;
        render('start-over');
      });
      actions.append(confirmBtn, cancelBtn);
    } else {
      const resetBtn = createButton('bc-btn', 'Start over (reset 8 scenarios)');
      resetBtn.dataset.focus = 'start-over';
      resetBtn.addEventListener('click', () => {
        confirmingReset = true;
        render('confirm-reset');
      });
      actions.append(resetBtn);
    }

    card.append(title, sub, learning, grid, list, actions);
    return card;
  }

  function applyFocus(goal: FocusGoal): void {
    if (goal === 'none') return;
    const selector =
      goal === 'next-check' ? '[data-focus="next-check"]' : `[data-focus="${goal}"]`;
    const target = root.querySelector<HTMLElement>(selector);
    target?.focus({ preventScroll: true });
  }

  function render(focusGoal: FocusGoal = 'none'): void {
    if (disposed) return;
    const activeScenario = SCENARIOS[progress.currentIndex] ?? SCENARIOS[0];
    const body = progress.showSummary
      ? renderSummaryView()
      : activeScenario
        ? renderScenarioCard(activeScenario)
        : createEl('p', '', 'No scenarios available.');

    root.replaceChildren(...renderTopHeader(), renderStepper(), body);
    applyFocus(focusGoal);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (disposed) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;

    if (event.key === 'Escape' && rulesOpen) {
      event.preventDefault();
      rulesOpen = false;
      render('rulebook-toggle');
      return;
    }

    const target = event.target;
    if (target instanceof HTMLElement) {
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable ||
        (target !== document.body &&
          target !== document.documentElement &&
          !root.contains(target))
      ) {
        return;
      }
    }

    if (progress.showSummary || rulesOpen) return;
    const activeScenario = SCENARIOS[progress.currentIndex];
    if (!activeScenario || progress.results[activeScenario.id]) return;

    const index = Number(event.key) - 1;
    const checks = getChecksForScenario(activeScenario);
    if (Number.isInteger(index) && index >= 0 && index < checks.length) {
      const opt = checks[index];
      if (!opt) return;
      const alreadyChecked = getCheckedForScenario(progress, activeScenario.id).includes(opt.id);
      if (!alreadyChecked) {
        event.preventDefault();
        persist(recordCheck(SCENARIOS, progress, activeScenario.id, opt.id));
        render('next-check');
      }
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('keydown', onKeyDown);
    root.remove();
  }

  window.addEventListener('keydown', onKeyDown);
  render(progress.showSummary ? 'summary-title' : 'case-title');

  return { dispose };
}
