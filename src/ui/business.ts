import './business.css';
import { DECISIONS, INSPECTIONS, type DecisionId } from '../lessons/returns/cases';
import { demand } from '../sim/orders';
import { OFFERS, runwayMonths, type Offer, type PitchResult } from '../sim/money';
import { SUPPLIERS } from '../sim/product';
import type { GameState, ReturnRecord, SalesWeekRecord } from '../sim/save';
import { STORY_RETURN_CASES } from '../sim/business';
import { formatRupees } from './format';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function panel(container: HTMLElement, title: string, aria: string): HTMLElement {
  const section = el('section', 'business-panel');
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-modal', 'true');
  section.setAttribute('aria-label', aria);
  section.append(el('h2', 'business-panel__title', title));
  container.append(section);
  return section;
}

function backButton(action: () => void): HTMLButtonElement {
  const button = el('button', 'business-panel__secondary', 'Back to town');
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function pitchOffers(progress: GameState['funding']): Offer[] {
  return OFFERS.filter((offer) => progress?.offerIds.includes(offer.id));
}

export function openFundingPanel(
  container: HTMLElement,
  initial: GameState,
  handlers: {
    onPitch(ask: number): { state: GameState; result: PitchResult };
    onBootstrap(): void;
    onAccept(offerId: string): void;
    onClose(): void;
  },
): { dispose(): void } {
  let state = initial;
  const section = panel(container, 'Chapter 5 · Money', 'Choose how to fund the business');
  const info = el('p', 'business-panel__copy', 'Bootstrap with the cash already in the business, or pitch Mrs Rao for an ask amount. Any accepted offer adds cash and reduces your share.');
  const balance = el('p', 'business-panel__balance');
  const form = el('div', 'business-panel__form');
  const askLabel = el('label', 'business-panel__label', 'Ask amount (₹)');
  const ask = el('input', 'business-panel__input');
  ask.type = 'number';
  ask.min = '0';
  ask.step = '1000';
  ask.inputMode = 'numeric';
  ask.value = String(state.funding?.askAmount ?? 100000);
  askLabel.append(ask);
  const pitchButton = el('button', 'business-panel__primary', 'Pitch Mrs Rao');
  pitchButton.type = 'button';
  form.append(askLabel, pitchButton);
  const feedback = el('ul', 'business-panel__list');
  const offers = el('div', 'business-panel__offers');
  const bootstrapButton = el('button', 'business-panel__secondary', 'Bootstrap with current cash');
  bootstrapButton.type = 'button';
  bootstrapButton.addEventListener('click', handlers.onBootstrap);
  const status = el('p', 'business-panel__status');
  status.setAttribute('role', 'status');
  section.append(info, balance, form, feedback, offers, bootstrapButton, status, backButton(handlers.onClose));

  function refreshBalance(): void {
    const cash = state.money ?? 0;
    balance.textContent = `Cash: ${formatRupees(cash)} · Runway: ${runwayMonths(cash).toFixed(1)} months · Founder share: ${state.founderPercent ?? 100}%`;
  }

  function showPitch(result: PitchResult): void {
    feedback.replaceChildren();
    result.feedback.forEach((line) => feedback.append(el('li', '', line)));
    offers.replaceChildren();
    result.offers.forEach((offer) => {
      const choice = el('button', 'business-panel__offer', `${offer.name} · ${formatRupees(offer.amount)} for ${offer.equityPercent}%`);
      choice.type = 'button';
      choice.addEventListener('click', () => handlers.onAccept(offer.id));
      offers.append(choice);
    });
    if (!result.accepted) status.textContent = 'Revise the ask and try again, or bootstrap with the cash you have.';
    else status.textContent = 'Choose one available offer, or revise the ask.';
  }

  if (state.funding?.feedback.length) {
    const candidates = pitchOffers(state.funding);
    showPitch({ accepted: candidates.length > 0, offers: candidates, feedback: state.funding.feedback });
  }
  pitchButton.addEventListener('click', () => {
    if (!Number.isSafeInteger(ask.valueAsNumber) || ask.valueAsNumber < 0) {
      status.textContent = 'Enter a whole-number ask of zero rupees or more.';
      return;
    }
    const result = handlers.onPitch(ask.valueAsNumber);
    state = result.state;
    showPitch(result.result);
  });
  refreshBalance();
  ask.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

export function openSellingPanel(
  container: HTMLElement,
  initial: GameState,
  onPlan: (restock: number, price: number) => GameState,
  onResolve: (state: GameState) => { ok: boolean; reason?: string },
  onClose: () => void,
): { dispose(): void } {
  let state = initial;
  const sales = state.sales!;
  const supplier = SUPPLIERS.find((item) => item.id === state.venture?.supplier)!;
  const section = panel(container, `Chapter 6 · Sell · Week ${sales.week}`, `Selling week ${sales.week}`);
  section.append(el('p', 'business-panel__balance', `Cash ${formatRupees(state.money ?? 0)} · Runway ${runwayMonths(state.money ?? 0).toFixed(1)} months · On hand ${sales.stock} boxes · ${supplier.name} at ${formatRupees(supplier.unitCost)} per restock box.`));
  if (sales.retryCount > 0) section.append(el('p', 'business-panel__muted', `Selling chapter retry ${sales.retryCount}. Your chapter-start cash checkpoint is restored.`));

  const controls = el('div', 'business-panel__form');
  const restockLabel = el('label', 'business-panel__label', `Restock boxes (0 or at least ${supplier.minOrder})`);
  const restock = el('input', 'business-panel__input');
  restock.type = 'number';
  restock.min = '0';
  restock.step = '1';
  restock.inputMode = 'numeric';
  restock.value = String(sales.plannedRestock);
  restockLabel.append(restock);
  const priceLabel = el('label', 'business-panel__label', 'Selling price per box (₹)');
  const price = el('input', 'business-panel__input');
  price.type = 'number';
  price.min = '0';
  price.step = '1';
  price.inputMode = 'numeric';
  price.value = String(sales.plannedPrice);
  priceLabel.append(price);
  controls.append(restockLabel, priceLabel);
  const preview = el('p', 'business-panel__preview');
  const status = el('p', 'business-panel__status');
  status.setAttribute('role', 'status');
  const run = el('button', 'business-panel__primary', `Sell week ${sales.week}`);
  run.type = 'button';
  section.append(controls, preview, status, run, backButton(onClose));
  if (sales.history.length) {
    const previous = el('section', 'business-panel__history');
    previous.append(el('h3', 'business-panel__heading', 'Previous weeks'));
    sales.history.forEach((record) => previous.append(renderWeek(record)));
    section.append(previous);
  }

  function refreshPlan(): void {
    if (!Number.isSafeInteger(restock.valueAsNumber) || !Number.isSafeInteger(price.valueAsNumber) || restock.valueAsNumber < 0 || price.valueAsNumber < 0) {
      preview.textContent = 'Enter whole-number boxes and a whole-number selling price.';
      return;
    }
    state = onPlan(restock.valueAsNumber, price.valueAsNumber);
    const demandUnits = demand({ price: price.valueAsNumber, evidence: state.evidence, trust: state.trust, week: sales.week });
    const available = sales.stock + restock.valueAsNumber;
    const cost = restock.valueAsNumber * supplier.unitCost;
    preview.textContent = `Restock cost ${formatRupees(cost)} · Planned demand ${demandUnits} · If sold now: ${Math.min(available, demandUnits)} sold, ${Math.max(0, demandUnits - available)} missed, ${Math.max(0, available - demandUnits)} left.`;
  }
  restock.addEventListener('input', refreshPlan);
  price.addEventListener('input', refreshPlan);
  run.addEventListener('click', () => {
    if (!Number.isSafeInteger(restock.valueAsNumber) || !Number.isSafeInteger(price.valueAsNumber) || restock.valueAsNumber < 0 || price.valueAsNumber < 0) {
      status.textContent = 'Enter whole-number boxes and a whole-number selling price.';
      return;
    }
    state = onPlan(restock.valueAsNumber, price.valueAsNumber);
    const result = onResolve(state);
    if (!result.ok) status.textContent = result.reason ?? 'This week could not be completed.';
  });
  refreshPlan();
  restock.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

function renderWeek(record: SalesWeekRecord): HTMLElement {
  const wrap = el('div', 'business-panel__week');
  wrap.append(el('h4', '', `Week ${record.week}`));
  wrap.append(el('p', '', `Demand ${record.demand} · Sold ${record.sold} · Missed ${record.missed} · Left ${record.left} · Defective returns: ${record.returns}`));
  wrap.append(el('p', '', `Profit ${formatRupees(record.profit)} · Cash ${formatRupees(record.cashAfter)}`));
  record.advice.forEach((line) => wrap.append(el('p', 'business-panel__muted', line)));
  return wrap;
}

export function openBankruptPanel(container: HTMLElement, onRetry: () => void, onClose: () => void): { dispose(): void } {
  const section = panel(container, 'The business ran out of cash', 'Retry the selling chapter');
  section.append(
    el('p', 'business-panel__copy', 'There is no cash left and no stock to sell, so the run ends early here. Retry the selling chapter from its saved starting cash and stock checkpoint.'),
    actionButton('Retry selling chapter', onRetry),
    backButton(onClose),
  );
  section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

export function openReturnsPanel(
  container: HTMLElement,
  initial: GameState,
  onInspect: (inspectionId: string) => GameState,
  onDecision: (decision: DecisionId) => void,
  onClose: () => void,
): { dispose(): void } {
  let state = initial;
  const progress = state.returnProgress!;
  const currentCase = STORY_RETURN_CASES[progress.index]!;
  const section = panel(container, `Chapter 7 · Returns · Case ${progress.index + 1} of 3`, `Return case ${progress.index + 1}`);
  const previous = progress.records.at(-1);
  if (previous) section.append(returnOutcome(previous));
  section.append(
    el('h3', 'business-panel__heading', `${currentCase.customerName} · ${currentCase.claimTitle}`),
    el('p', 'business-panel__copy', currentCase.customerMessage),
    el('p', 'business-panel__muted', `Order ${currentCase.orderDaysAgo} days ago · Check the evidence before choosing what to do.`),
  );
  const inspections = el('div', 'business-panel__inspections');
  const findings = el('div', 'business-panel__findings');
  section.append(el('h3', 'business-panel__heading', 'Inspect the return'), inspections, findings);
  const decisionHeading = el('h3', 'business-panel__heading', 'Choose an action');
  const actions = el('div', 'business-panel__actions');
  DECISIONS.forEach((decision) => {
    const choice = actionButton(`${decision.label} · ${decision.buttonHint} — ${decision.ruleSummary}`, () => onDecision(decision.id));
    actions.append(choice);
  });
  section.append(decisionHeading, actions, backButton(onClose));
  if (state.sales?.history.length) {
    const weeks = el('section', 'business-panel__history');
    weeks.append(el('h3', 'business-panel__heading', 'Three weeks of selling'));
    state.sales.history.forEach((record) => weeks.append(renderWeek(record)));
    section.append(weeks);
  }

  const inspectionButtons = new Map<string, HTMLButtonElement>();
  for (const inspection of INSPECTIONS[currentCase.product]) {
    const button = actionButton(`${inspection.label} · ${inspection.minutes} min — ${inspection.hint}`, () => {
      state = onInspect(inspection.id);
      refreshFindings();
    });
    inspectionButtons.set(inspection.id, button);
    inspections.append(button);
  }
  function refreshFindings(): void {
    findings.replaceChildren();
    for (const [id, button] of inspectionButtons) {
      const inspected = state.returnProgress?.inspectedIds.includes(id) ?? false;
      button.setAttribute('aria-pressed', String(inspected));
      if (inspected) {
        const finding = currentCase.findings[id];
        if (finding) findings.append(el('p', 'business-panel__finding', finding.summary));
      }
    }
  }
  refreshFindings();
  inspectionButtons.values().next().value?.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

function returnOutcome(record: ReturnRecord): HTMLElement {
  const wrap = el('section', 'business-panel__history');
  wrap.append(el('h3', 'business-panel__heading', `Previous case · ${record.verdict}`));
  wrap.append(el('p', '', record.outcomeNote));
  wrap.append(el('p', '', `Cash ${record.cashChange >= 0 ? '+' : ''}${formatRupees(record.cashChange)} · Trust ${record.trustChange >= 0 ? '+' : ''}${record.trustChange}`));
  record.missedClues.forEach((clue) => wrap.append(el('p', 'business-panel__muted', clue)));
  wrap.append(el('p', 'business-panel__lesson', record.takeaway));
  return wrap;
}

export function openEndingPanel(
  container: HTMLElement,
  state: GameState,
  timeline: string[],
  nextStep: string,
  onStartOver: () => void,
  reflection: string[] = [],
): { dispose(): void } {
  const section = panel(container, 'First Rupee · The end', 'Business story debrief');
  section.append(el('p', 'business-panel__balance', `Cash ${formatRupees(state.money ?? 0)} · Founder share ${state.founderPercent ?? 100}% · Runway ${runwayMonths(state.money ?? 0).toFixed(1)} months`));
  section.append(el('h3', 'business-panel__heading', 'Your timeline'));
  const list = el('ol', 'business-panel__timeline');
  timeline.forEach((entry) => list.append(el('li', '', entry)));
  section.append(list);
  if (reflection.length) {
    section.append(el('h3', 'business-panel__heading', 'Your promise to Amma'));
    reflection.forEach((line) => section.append(el('p', 'business-panel__finding', line)));
  }
  section.append(el('h3', 'business-panel__heading', 'What to try next'), el('p', 'business-panel__lesson', nextStep));
  section.append(actionButton('Start over', onStartOver));
  section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

function actionButton(text: string, action: () => void): HTMLButtonElement {
  const button = el('button', 'business-panel__action', text);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}
