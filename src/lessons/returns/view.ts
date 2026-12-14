/**
 * ReturnsDesk interactive view.
 *
 * All visible strings go through textContent only (never innerHTML).
 * Keyboard usable, mobile-safe at 375px, and saves progress safely.
 */
import './returns.css';
import {
  CASES,
  DECISIONS,
  PRODUCTS,
  type DecisionId,
  type ReturnCase,
} from './cases';
import {
  calculateInspectionMinutes,
  clearProgress,
  emptyProgress,
  evaluateCase,
  formatRupees,
  getInspectedForCase,
  getInspectionsForCase,
  loadProgress,
  recordInspection,
  saveProgress,
  selectCaseIndex,
  submitDecision,
  summarizeProgress,
  type ReturnsProgress,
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
  | 'next-inspection'
  | 'confirm-reset'
  | 'start-over';

const VERDICT_HEADING: Record<Verdict, string> = {
  best: 'Spot on',
  lucky: 'Right call, skipped proof',
  suboptimal: 'Safe, left money on table',
  wrong: 'Costly mistake',
};

const DECISION_LABEL: Record<DecisionId, string> = {
  restock: 'Restock as new',
  'open-box': 'Sell as open-box',
  repair: 'Repair & refurbish',
  supplier: 'Claim supplier credit',
  recycle: 'Accept & recycle',
  reject: 'Reject return',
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
 * Mount the ReturnsDesk lesson inside `container`.
 * Callers can tear it down cleanly via `dispose()`.
 */
export function openReturnsDesk(
  container: HTMLElement,
  onExit: () => void,
): { dispose(): void } {
  const store = getSafeStorage();
  let progress: ReturnsProgress = loadProgress(store, CASES);
  let storageOk = store !== null;
  let rulesOpen = false;
  let confirmingReset = false;
  let disposed = false;

  const root = createEl('section', 'rd');
  root.setAttribute('aria-labelledby', 'rd-desk-title');
  container.appendChild(root);

  let statValEls: HTMLElement[] = [];
  let stepperBtns: HTMLButtonElement[] = [];
  let rulebookHost: HTMLElement | null = null;
  let bodyHost: HTMLElement | null = null;
  let rulesBtnEl: HTMLButtonElement | null = null;
  let summaryBtnEl: HTMLButtonElement | null = null;
  let shellMounted = false;

  function persist(next: ReturnsProgress): void {
    progress = next;
    storageOk = saveProgress(store, next);
  }

  function exit(): void {
    if (disposed) return;
    dispose();
    onExit();
  }

  function renderRulebook(): HTMLElement {
    const panel = createEl('section', 'rd-rulebook');
    panel.id = 'rd-rulebook';
    panel.setAttribute('aria-label', 'Invented example rules and prices');

    const head = createEl('div', 'rd-rulebook__head');
    head.append(createEl('h2', 'rd-rulebook__title', 'Example Desk Rules & Prices'));
    const closeBtn = createButton('rd-mini-btn', 'Close (Esc)');
    closeBtn.dataset.focus = 'rulebook-close';
    closeBtn.addEventListener('click', () => {
      rulesOpen = false;
      renderRulebookOnly('rulebook-toggle');
    });
    head.append(closeBtn);

    const intro = createEl(
      'p',
      'rd-section__help',
      'Invented example figures for learning — real marketplaces and brands vary.',
    );

    const prodHeading = createEl('h3', 'rd-rulebook__sub', 'Products on your desk');
    const prodList = createEl('ul', 'rd-rulebook__list');
    for (const product of Object.values(PRODUCTS)) {
      const item = createEl('li', 'rd-rulebook__row');
      const title = createEl('strong', '', `${product.name}: `);
      const body = createEl(
        'span',
        '',
        `Sell ${formatRupees(product.price)} · Wholesale cost ${formatRupees(product.unitCost)} — ${product.summary}`,
      );
      item.append(title, body);
      prodList.append(item);
    }

    const decHeading = createEl('h3', 'rd-rulebook__sub', 'Decision guidelines');
    const decList = createEl('ul', 'rd-rulebook__list');
    for (const dec of DECISIONS) {
      const item = createEl('li', 'rd-rulebook__row');
      const title = createEl('strong', '', `${dec.label}: `);
      const body = createEl('span', '', dec.ruleSummary);
      item.append(title, body);
      decList.append(item);
    }

    panel.append(head, intro, prodHeading, prodList, decHeading, decList);
    return panel;
  }

  function renderTopHeader(): HTMLElement[] {
    const bar = createEl('div', 'rd-bar');
    const backBtn = createButton('rd-btn rd-btn--ghost', '← Back to lessons');
    backBtn.addEventListener('click', exit);

    const actions = createEl('div', 'rd-bar__actions');
    const rulesBtn = createButton('rd-btn rd-btn--ghost', 'Rules & prices');
    rulesBtn.setAttribute('aria-expanded', String(rulesOpen));
    if (rulesOpen) rulesBtn.setAttribute('aria-controls', 'rd-rulebook');
    rulesBtn.dataset.focus = 'rulebook-toggle';
    rulesBtn.addEventListener('click', () => {
      rulesOpen = !rulesOpen;
      renderRulebookOnly(rulesOpen ? 'rulebook-close' : 'rulebook-toggle');
    });
    rulesBtnEl = rulesBtn;

    const summaryBtn = createButton(
      'rd-btn rd-btn--ghost',
      progress.showSummary ? 'Back to case' : 'Shift summary',
    );
    summaryBtn.setAttribute('aria-pressed', String(progress.showSummary));
    summaryBtn.addEventListener('click', () => {
      confirmingReset = false;
      const nextSummary = !progress.showSummary;
      persist(selectCaseIndex(CASES, progress, progress.currentIndex, nextSummary));
      render(nextSummary ? 'summary-title' : 'case-title');
    });
    summaryBtnEl = summaryBtn;

    actions.append(rulesBtn, summaryBtn);
    bar.append(backBtn, actions);

    const head = createEl('header', 'rd-head');
    const eyebrow = createEl('p', 'rd-eyebrow', 'Direct Lesson · Returns Handling');
    const title = createEl('h1', 'rd-title', 'ReturnsDesk');
    title.id = 'rd-desk-title';
    const notice = createEl(
      'p',
      'rd-notice',
      'Invented examples notice: all rupee prices, repair costs, and return rules here are invented training examples, not real store policies.',
    );
    notice.setAttribute('role', 'note');
    head.append(eyebrow, title, notice);

    if (!storageOk) {
      head.append(
        createEl(
          'p',
          'rd-save-warn',
          'Progress could not be saved because browser storage is unavailable.',
        ),
      );
    }

    const summary = summarizeProgress(CASES, progress);
    const stats = createEl('div', 'rd-stats');
    stats.setAttribute('aria-label', 'Shift progress');

    const statItems: Array<{ label: string; value: string; negative?: boolean }> = [
      { label: 'Cases', value: `${summary.completedCount} / ${summary.totalCases}` },
      {
        label: 'Recovered',
        value: formatRupees(summary.totalRecovered),
        negative: summary.totalRecovered < 0,
      },
      { label: 'Time spent', value: `${summary.totalMinutes} min` },
    ];

    statValEls = [];
    for (const item of statItems) {
      const box = createEl('div', 'rd-stat');
      const valEl = createEl(
        'span',
        `rd-stat__val${item.negative ? ' rd-stat__val--neg' : ''}`,
        item.value,
      );
      statValEls.push(valEl);
      box.append(
        createEl('span', 'rd-stat__label', item.label),
        valEl,
      );
      stats.append(box);
    }

    const blocks: HTMLElement[] = [bar, head, stats];
    return blocks;
  }

  function renderStepper(): HTMLElement {
    const nav = createEl('nav', 'rd-stepper');
    nav.setAttribute('aria-label', 'Cases 1 to 12');

    stepperBtns = [];
    CASES.forEach((returnCase, idx) => {
      const saved = progress.results[returnCase.id];
      const evaluation = saved
        ? evaluateCase(returnCase, saved.inspectedIds, saved.decision)
        : null;
      const verdictClass = evaluation ? ` rd-step--${evaluation.verdict}` : '';
      const btn = createButton(
        `rd-step${verdictClass}`,
        String(returnCase.number).padStart(2, '0'),
      );
      const statusLabel = evaluation ? VERDICT_HEADING[evaluation.verdict] : 'Pending';
      btn.setAttribute(
        'aria-label',
        `Case ${returnCase.number}: ${PRODUCTS[returnCase.product].name} — ${statusLabel}`,
      );
      if (!progress.showSummary && idx === progress.currentIndex) {
        btn.setAttribute('aria-current', 'step');
      }
      btn.addEventListener('click', () => {
        confirmingReset = false;
        persist(selectCaseIndex(CASES, progress, idx, false));
        render('case-title');
      });
      stepperBtns.push(btn);
      nav.append(btn);
    });

    return nav;
  }

  function renderDebrief(returnCase: ReturnCase, inspectedIds: string[], decision: DecisionId): HTMLElement {
    const result = evaluateCase(returnCase, inspectedIds, decision);
    const debrief = createEl('section', `rd-debrief rd-debrief--${result.verdict}`);
    debrief.setAttribute('aria-live', 'polite');

    const title = createEl(
      'h3',
      'rd-debrief__title',
      `Outcome · ${VERDICT_HEADING[result.verdict]}`,
    );
    title.tabIndex = -1;
    title.dataset.focus = 'debrief-title';

    const figs = createEl('div', 'rd-debrief__figs');
    const figRows = [
      { key: 'Money recovered', val: formatRupees(result.moneyRecovered) },
      {
        key: 'Best possible',
        val: `${formatRupees(result.bestMoneyRecovered)} (${DECISION_LABEL[result.bestDecision]})`,
      },
      {
        key: 'Time spent',
        val: `${result.minutesSpent} min (par ${result.parMinutes} min)`,
      },
    ];
    for (const row of figRows) {
      const cell = createEl('div', 'rd-debrief__fig');
      cell.append(createEl('span', 'rd-debrief__k', row.key), createEl('span', 'rd-debrief__v', row.val));
      figs.append(cell);
    }

    const note = createEl(
      'p',
      'rd-debrief__note',
      `Money effect: ${formatRupees(result.moneyRecovered)} recovered${result.moneyMissed > 0 ? `; ${formatRupees(result.moneyMissed)} less than the best option` : ''}. Why: ${result.outcomeNote}`,
    );

    const missedBox = createEl('div', 'rd-missed');
    missedBox.append(createEl('h4', 'rd-missed__head', 'What was missed'));
    const missedList = createEl('ul', 'rd-missed__list');

    if (result.moneyMissed > 0) {
      missedList.append(
        createEl(
          'li',
          '',
          `Left ${formatRupees(result.moneyMissed)} on the table vs "${DECISION_LABEL[result.bestDecision]}".`,
        ),
      );
    }
    for (const clue of result.missedClues) {
      missedList.append(createEl('li', '', clue));
    }
    if (result.missedClues.length === 0 && result.moneyMissed === 0) {
      const msg =
        result.extraMinutes > 0
          ? `Nothing crucial missed — you ran extra checks (+${result.extraMinutes} min over ${result.parMinutes} min par).`
          : 'Nothing missed — crucial proof verified right on par time.';
      missedList.append(createEl('li', '', msg));
    }
    missedBox.append(missedList);

    const takeaway = createEl('p', 'rd-takeaway', `Lesson: ${returnCase.takeaway}`);

    const nextRow = createEl('div', 'rd-debrief__next');
    if (progress.currentIndex < CASES.length - 1) {
      const nextBtn = createButton('rd-btn rd-btn--primary', 'Next case →');
      nextBtn.addEventListener('click', () => {
        persist(selectCaseIndex(CASES, progress, progress.currentIndex + 1, false));
        render('case-title');
      });
      nextRow.append(nextBtn);
    } else {
      const sumBtn = createButton('rd-btn rd-btn--primary', 'View shift summary →');
      sumBtn.addEventListener('click', () => {
        persist(selectCaseIndex(CASES, progress, progress.currentIndex, true));
        render('summary-title');
      });
      nextRow.append(sumBtn);
    }

    debrief.append(title, figs, note, missedBox, takeaway, nextRow);
    return debrief;
  }

  function renderCaseCard(returnCase: ReturnCase): HTMLElement {
    const product = PRODUCTS[returnCase.product];
    const saved = progress.results[returnCase.id];
    const inspectedIds = getInspectedForCase(progress, returnCase.id);
    const inspectedSet = new Set(inspectedIds);
    const minutesSpent = calculateInspectionMinutes(returnCase, inspectedIds);
    const inspections = getInspectionsForCase(returnCase);

    const card = createEl('article', 'rd-card');

    const top = createEl('div', 'rd-case-top');
    top.append(
      createEl('p', 'rd-case-kicker', `Case ${returnCase.number} of ${CASES.length}`),
    );
    const navBtns = createEl('div', 'rd-case-nav');
    const prevBtn = createButton('rd-mini-btn', '← Prev');
    prevBtn.disabled = progress.currentIndex === 0;
    prevBtn.addEventListener('click', () => {
      persist(selectCaseIndex(CASES, progress, progress.currentIndex - 1, false));
      render('case-title');
    });
    const nextBtn = createButton('rd-mini-btn', 'Next →');
    nextBtn.disabled = progress.currentIndex >= CASES.length - 1;
    nextBtn.addEventListener('click', () => {
      persist(selectCaseIndex(CASES, progress, progress.currentIndex + 1, false));
      render('case-title');
    });
    navBtns.append(prevBtn, nextBtn);
    top.append(navBtns);

    const caseTitle = createEl('h2', 'rd-case-title', product.name);
    caseTitle.tabIndex = -1;
    caseTitle.dataset.focus = 'case-title';

    const meta = createEl('div', 'rd-meta');
    meta.append(
      createEl('span', '', `Price ${formatRupees(product.price)}`),
      createEl('span', '', `Wholesale ${formatRupees(product.unitCost)}`),
      createEl('span', '', returnCase.customerName),
      createEl('span', '', `Delivered ${returnCase.orderDaysAgo}d ago`),
    );

    const claim = createEl('div', 'rd-claim');
    claim.append(
      createEl('p', 'rd-claim__title', `Return request: ${returnCase.claimTitle}`),
      createEl('p', 'rd-claim__msg', `"${returnCase.customerMessage}"`),
    );

    const inspectSec = createEl('section', 'rd-section');
    const inspectHead = createEl('div', 'rd-section__head');
    inspectHead.append(
      createEl('h3', 'rd-section__title', '1. Choose inspections'),
      createEl('span', 'rd-section__time', `Time spent: ${minutesSpent} min`),
    );
    inspectSec.append(inspectHead);

    if (!saved) {
      inspectSec.append(
        createEl(
          'p',
          'rd-section__help',
          'Each check costs minutes. Press 1–5 or click to inspect before deciding.',
        ),
      );
    }

    const inspectList = createEl('ul', 'rd-inspect-list');
    let markedNextInspection = false;
    inspections.forEach((opt, i) => {
      const done = inspectedSet.has(opt.id);
      const li = createEl('li', `rd-inspect-item${done ? ' is-done' : ''}`);
      const btn = createButton('rd-inspect-btn', '');
      btn.disabled = done || Boolean(saved);
      btn.setAttribute('aria-pressed', String(done));
      if (!done && !saved && !markedNextInspection) {
        btn.dataset.focus = 'next-inspection';
        markedNextInspection = true;
      }

      const left = createEl('span', 'rd-inspect-btn__left');
      left.append(createEl('span', 'rd-key', String(i + 1)));
      const textWrap = createEl('span', 'rd-inspect-btn__text');
      textWrap.append(
        createEl('span', 'rd-inspect-btn__label', opt.label),
        createEl('span', 'rd-inspect-btn__hint', opt.hint),
      );
      left.append(textWrap);

      const cost = createEl(
        'span',
        'rd-cost',
        done ? `Checked · ${opt.minutes} min` : `+${opt.minutes} min`,
      );
      btn.append(left, cost);

      btn.addEventListener('click', () => {
        persist(recordInspection(CASES, progress, returnCase.id, opt.id));
        render('next-inspection');
      });

      li.append(btn);
      if (done) {
        const finding = returnCase.findings[opt.id];
        if (finding) {
          const findingEl = createEl('p', 'rd-finding', `Finding: ${finding.summary}`);
          li.append(findingEl);
        }
      }
      inspectList.append(li);
    });
    inspectSec.append(inspectList);

    card.append(top, caseTitle, meta, claim, inspectSec);

    if (saved) {
      card.append(renderDebrief(returnCase, saved.inspectedIds, saved.decision));
    } else {
      const decSec = createEl('section', 'rd-section');
      decSec.append(createEl('h3', 'rd-section__title', '2. Decide return handling'));
      decSec.append(
        createEl(
          'p',
          'rd-section__help',
          'Pick an outcome based on your findings and the example desk rules.',
        ),
      );
      const decGrid = createEl('div', 'rd-decisions');
      for (const dec of DECISIONS) {
        const decBtn = createButton('rd-decision-btn', '');
        if (!markedNextInspection && dec.id === 'restock') {
          decBtn.dataset.focus = 'next-inspection';
        }
        decBtn.append(
          createEl('span', 'rd-decision-btn__title', dec.label),
          createEl('span', 'rd-decision-btn__hint', dec.buttonHint),
        );
        decBtn.addEventListener('click', () => {
          persist(submitDecision(CASES, progress, returnCase.id, dec.id));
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
    const summary = summarizeProgress(CASES, progress);
    const card = createEl('section', 'rd-card');

    const title = createEl('h2', 'rd-case-title', 'Shift Summary');
    title.tabIndex = -1;
    title.dataset.focus = 'summary-title';

    const sub = createEl(
      'p',
      'rd-section__help',
      `Completed ${summary.completedCount} of ${summary.totalCases} invented example cases.`,
    );
    const learning = createEl(
      'p',
      'rd-section__help',
      'What you learned: inspect the return before choosing its next step. Match condition and proof to the route that recovers the most value, then weigh that recovery against the time spent.',
    );

    const grid = createEl('div', 'rd-summary-grid');
    const summaryCards = [
      {
        label: 'Recovered',
        val: `${formatRupees(summary.totalRecovered)} / ${formatRupees(summary.maxPossibleRecovered)}`,
      },
      { label: 'Missed value', val: formatRupees(summary.totalMissedMoney) },
      { label: 'Shift time', val: `${summary.totalMinutes} min (par ${summary.totalParMinutes} min)` },
      { label: 'Verified best', val: `${summary.proofVerifiedCalls} / ${summary.totalCases}` },
    ];
    for (const item of summaryCards) {
      const box = createEl('div', 'rd-stat');
      box.append(
        createEl('span', 'rd-stat__label', item.label),
        createEl('span', 'rd-stat__val', item.val),
      );
      grid.append(box);
    }

    const list = createEl('ul', 'rd-summary-list');
    CASES.forEach((returnCase, idx) => {
      const row = createEl('li', 'rd-summary-row');
      const info = createEl('div', 'rd-summary-row__info');
      const saved = progress.results[returnCase.id];
      const titleText = `#${String(returnCase.number).padStart(2, '0')} · ${PRODUCTS[returnCase.product].name}`;
      info.append(createEl('p', 'rd-summary-row__title', titleText));

      if (saved) {
        const res = evaluateCase(returnCase, saved.inspectedIds, saved.decision);
        const missedTag =
          res.missedClues.length > 0 ? ` · ${res.missedClues.length} clue missed` : '';
        info.append(
          createEl(
            'p',
            'rd-summary-row__sub',
            `${VERDICT_HEADING[res.verdict]} · ${DECISION_LABEL[res.decision]} · ${formatRupees(res.moneyRecovered)} · ${res.minutesSpent} min${missedTag}`,
          ),
        );
      } else {
        info.append(createEl('p', 'rd-summary-row__sub', 'Not yet decided'));
      }

      const openBtn = createButton('rd-mini-btn', saved ? 'Review' : 'Open');
      openBtn.addEventListener('click', () => {
        confirmingReset = false;
        persist(selectCaseIndex(CASES, progress, idx, false));
        render('case-title');
      });

      row.append(info, openBtn);
      list.append(row);
    });

    const actions = createEl('div', 'rd-summary-actions');
    const backCasesBtn = createButton('rd-btn rd-btn--primary', 'Back to cases');
    backCasesBtn.addEventListener('click', () => {
      confirmingReset = false;
      persist(selectCaseIndex(CASES, progress, progress.currentIndex, false));
      render('case-title');
    });
    actions.append(backCasesBtn);

    if (confirmingReset) {
      const confirmBtn = createButton('rd-btn rd-btn--danger', 'Confirm reset');
      confirmBtn.dataset.focus = 'confirm-reset';
      confirmBtn.addEventListener('click', () => {
        confirmingReset = false;
        clearProgress(store);
        progress = emptyProgress();
        storageOk = saveProgress(store, progress);
        render('case-title');
      });

      const cancelBtn = createButton('rd-btn', 'Cancel');
      cancelBtn.addEventListener('click', () => {
        confirmingReset = false;
        render('start-over');
      });
      actions.append(confirmBtn, cancelBtn);
    } else {
      const resetBtn = createButton('rd-btn', 'Start over (reset 12 cases)');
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
      goal === 'next-inspection' ? '[data-focus="next-inspection"]' : `[data-focus="${goal}"]`;
    const target = root.querySelector<HTMLElement>(selector);
    target?.focus({ preventScroll: true });
  }

  function updateShellState(): void {
    const summary = summarizeProgress(CASES, progress);
    const values = [
      { text: `${summary.completedCount} / ${summary.totalCases}`, neg: false },
      { text: formatRupees(summary.totalRecovered), neg: summary.totalRecovered < 0 },
      { text: `${summary.totalMinutes} min`, neg: false },
    ];
    values.forEach((item, i) => {
      const el = statValEls[i];
      if (!el) return;
      el.textContent = item.text;
      el.classList.toggle('rd-stat__val--neg', item.neg);
    });
    if (rulesBtnEl) {
      rulesBtnEl.setAttribute('aria-expanded', String(rulesOpen));
      if (rulesOpen) rulesBtnEl.setAttribute('aria-controls', 'rd-rulebook');
      else rulesBtnEl.removeAttribute('aria-controls');
    }
    if (summaryBtnEl) {
      summaryBtnEl.textContent = progress.showSummary ? 'Back to case' : 'Shift summary';
      summaryBtnEl.setAttribute('aria-pressed', String(progress.showSummary));
    }
    CASES.forEach((returnCase, idx) => {
      const btn = stepperBtns[idx];
      if (!btn) return;
      const saved = progress.results[returnCase.id];
      const evaluation = saved
        ? evaluateCase(returnCase, saved.inspectedIds, saved.decision)
        : null;
      btn.className = `rd-step${evaluation ? ` rd-step--${evaluation.verdict}` : ''}`;
      const statusLabel = evaluation ? VERDICT_HEADING[evaluation.verdict] : 'Pending';
      btn.setAttribute(
        'aria-label',
        `Case ${returnCase.number}: ${PRODUCTS[returnCase.product].name} — ${statusLabel}`,
      );
      if (!progress.showSummary && idx === progress.currentIndex) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  function renderRulebookOnly(focusGoal: FocusGoal = 'none'): void {
    if (disposed || !rulebookHost) return;
    if (rulesOpen) rulebookHost.replaceChildren(renderRulebook());
    else rulebookHost.replaceChildren();
    updateShellState();
    applyFocus(focusGoal);
  }

  function render(focusGoal: FocusGoal = 'none'): void {
    if (disposed) return;
    if (!shellMounted) {
      rulebookHost = createEl('div', '');
      bodyHost = createEl('div', '');
      root.replaceChildren(...renderTopHeader(), rulebookHost, renderStepper(), bodyHost);
      shellMounted = true;
    }
    if (rulebookHost) {
      if (rulesOpen && !rulebookHost.firstElementChild) rulebookHost.replaceChildren(renderRulebook());
      else if (!rulesOpen && rulebookHost.firstElementChild) rulebookHost.replaceChildren();
    }
    updateShellState();

    const activeCase = CASES[progress.currentIndex] ?? CASES[0];
    const body = progress.showSummary
      ? renderSummaryView()
      : activeCase
        ? renderCaseCard(activeCase)
        : createEl('p', '', 'No cases available.');

    bodyHost!.replaceChildren(body);
    applyFocus(focusGoal);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (disposed) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;

    if (event.key === 'Escape' && rulesOpen) {
      event.preventDefault();
      rulesOpen = false;
      renderRulebookOnly('rulebook-toggle');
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
    const activeCase = CASES[progress.currentIndex];
    if (!activeCase || progress.results[activeCase.id]) return;

    const index = Number(event.key) - 1;
    const inspections = getInspectionsForCase(activeCase);
    if (Number.isInteger(index) && index >= 0 && index < inspections.length) {
      const opt = inspections[index];
      if (!opt) return;
      const alreadyChecked = getInspectedForCase(progress, activeCase.id).includes(opt.id);
      if (!alreadyChecked) {
        event.preventDefault();
        persist(recordInspection(CASES, progress, activeCase.id, opt.id));
        render('next-inspection');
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
