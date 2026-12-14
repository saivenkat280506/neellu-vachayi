import { formatRupees } from './format';
import { voice } from '../audio/shared';
import { typeCaption } from './caption';
import './business.css';
import type { BatchChoice, CustomerAnswer } from '../sim/customers';
import { customerAnswerText, customerBudget, currentRoundSales, evaluateCustomerOffer, STORY_CUSTOMERS } from '../sim/customers';
import { SUPPLIERS } from '../sim/product';
import type { CustomerStoryProgress, GameState, StoryWeekRecord } from '../sim/save';

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = cls;
  element.textContent = text;
  return element;
}

const BATCH_LABELS: Record<string, string> = {
  stop: 'stop the batch',
  fix: 'fix it in production',
  ship: 'ship with a note and discount',
  recall: 'recall later',
};

export function openCustomerConversation(
  container: HTMLElement,
  customerId: string,
  initialState: GameState,
  onClose: (offer: { price: number; answer: CustomerAnswer } | null) => void,
): { dispose(): void } {
  const customer = STORY_CUSTOMERS.find((person) => person.id === customerId)!;
  const id = customer.id;
  const panel = node('section', 'talk', '');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', `Sell to ${customer.name}`);
  container.append(panel);
  let step = 0;
  let answer: CustomerAnswer | null = null;
  let price = initialState.venture?.price ?? 1200;
  let finished = false;
  const close = (offer: { price: number; answer: CustomerAnswer } | null) => {
    if (finished) return;
    finished = true;
    window.removeEventListener('keydown', onKey);
    panel.remove();
    onClose(offer);
  };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && step !== 3) close(null); };
  function show(): void {
    const content = node('div', 'talk__said', '');
    content.setAttribute('aria-live', 'polite');
    const title = node('h2', 'business-panel__title', `${customer.name} · customer conversation`);
    const text = step === 0
      ? 'You explain that the lunch box is designed to carry a home-cooked meal through the workday.'
      : step === 1
        ? `Set a price for this customer. ${budgetHint()}`
        : step === 2
          ? customer.objection
          : resultCopy();
    const words = node('p', 'talk__text', text);
    content.append(words);
    if (step === 2) typeCaption(words, customer.objection, voice.speak(customer.objection, customer.name));
    const choices = node('div', 'business-panel__actions', '');
    const add = (label: string, action: () => void) => {
      const button = node('button', 'business-panel__action', label);
      button.type = 'button'; button.addEventListener('click', action); choices.append(button);
    };
    if (step === 0) add('Make a pitch', () => { step = 1; show(); });
    else if (step === 1) {
      const label = node('label', 'business-panel__label', 'Offer price (₹)');
      const input = node('input', 'business-panel__input');
      input.type = 'number'; input.min = '0'; input.step = '1'; input.inputMode = 'numeric'; input.value = String(price);
      label.append(input);
      // A slider and quick steps beside the exact box, and what the price earns.
      const unitCost = SUPPLIERS.find((item) => item.id === initialState.venture?.supplier)?.unitCost ?? 0;
      const slider = node('input', 'business-panel__range');
      slider.type = 'range';
      slider.min = String(Math.max(0, Math.round(unitCost * 0.5 / 10) * 10));
      slider.max = String(Math.max(2000, Math.round(unitCost * 3 / 10) * 10));
      slider.step = '10';
      slider.value = String(price);
      slider.setAttribute('aria-label', 'Offer price slider');
      const margin = node('p', 'business-panel__margin', '');
      const sync = (next: number, from?: HTMLInputElement) => {
        price = Math.max(0, Math.round(next));
        if (from !== input) input.value = String(price);
        if (from !== slider) slider.value = String(price);
        const profit = price - unitCost;
        margin.textContent = unitCost
          ? `Each box cost you ${formatRupees(unitCost)}. At ${formatRupees(price)} you ${profit >= 0 ? `make ${formatRupees(profit)}` : `lose ${formatRupees(-profit)}`} per box.`
          : '';
        margin.classList.toggle('is-loss', profit < 0);
      };
      input.addEventListener('input', () => { if (Number.isFinite(input.valueAsNumber)) sync(input.valueAsNumber, input); });
      slider.addEventListener('input', () => sync(Number(slider.value), slider));
      const steps = node('div', 'business-panel__steps', '');
      for (const delta of [-50, 50]) {
        const button = node('button', 'business-panel__step', `${delta > 0 ? '+' : '−'}₹50`);
        button.type = 'button';
        button.addEventListener('click', () => sync(price + delta));
        steps.append(button);
      }
      content.append(label, slider, steps, margin);
      sync(price);
      add('Share price and hear the concern', () => {
        if (!Number.isSafeInteger(input.valueAsNumber) || input.valueAsNumber < 0) {
          content.append(node('p', 'business-panel__status', 'Enter a whole-number price of zero or more rupees.'));
          return;
        }
        price = input.valueAsNumber; step = 2; show();
      });
      input.focus({ preventScroll: true });
    } else if (step === 2) {
      // No labels and a different order per customer: the player judges the words.
      const orders = [['vague', 'relevant', 'overpromise'], ['overpromise', 'vague', 'relevant'], ['relevant', 'overpromise', 'vague']] as const;
      const order = orders[STORY_CUSTOMERS.findIndex((person) => person.id === id) % orders.length]!;
      for (const choice of order) {
        add(`“${customerAnswerText(id, choice)}”`, () => { answer = choice; step = 3; show(); });
      }
    } else if (answer) {
      add('Record this outcome', () => close({ price, answer: answer! }));
    }
    const leave = node('button', 'business-panel__secondary', 'End conversation');
    leave.type = 'button'; leave.addEventListener('click', () => close(null));
    // Once the customer has answered, the outcome stands.
    panel.replaceChildren(title, content, choices, ...(step === 3 ? [] : [leave]));
    choices.querySelector('button')?.focus({ preventScroll: true });
  }
  window.addEventListener('keydown', onKey);
  show();
  return { dispose() { window.removeEventListener('keydown', onKey); panel.remove(); } };

  /** A read of the person, not their exact budget: pricing is a judgment call. */
  function budgetHint(): string {
    const factor = STORY_CUSTOMERS.find((person) => person.id === id)?.budgetFactor ?? 1;
    if (factor >= 1.15) return 'They do not seem worried about money.';
    if (factor >= 1) return 'They look ready to pay a fair price.';
    if (factor >= 0.88) return 'They check prices carefully.';
    return 'They are watching every rupee this month.';
  }

  function customerBudgetForCustomer(): number {
    return customerBudget(initialState, id);
  }
  function resultCopy(): string {
    if (!answer) return '';
    const result = evaluateCustomerOffer(initialState, id, price, answer);
    if (result === 'bought') return answer === 'overpromise'
      ? `They accept ₹${price} today, trusting your promise. That promise will be remembered.`
      : `They accept at ₹${price}. This sale will add ₹${price} and use one box.`;
    if (result === 'not-at-this-price') return `They say “not at this price.” Their budget is around ₹${customerBudgetForCustomer()}.`;
    return 'They are not convinced by that answer and leave without buying.';
  }
}


export function openCustomerRetry(container: HTMLElement, progress: CustomerStoryProgress, onRetry: () => void, onClose: () => void) {
  const section = makeDialog(container, 'Chapter 6 · What customers said', 'Customer feedback');
  const roundSales = currentRoundSales(progress);
  const sold = roundSales.filter((sale) => sale.outcome === 'sold').length;
  const remaining = STORY_CUSTOMERS.filter((customer) => {
    const attempts = roundSales.filter((sale) => sale.customerId === customer.id);
    return !attempts.some((sale) => sale.outcome === 'sold') && attempts.length < 2;
  }).length;
  const possible = sold + Math.min(remaining, progress.stock);
  section.append(node('p', 'business-panel__copy', `This round can reach at most ${possible} of 5 sales with ${progress.stock} boxes left. Review the feedback, then retry to restore the round’s starting cash and stock.`));
  for (const sale of progress.sales) {
    const person = STORY_CUSTOMERS.find((entry) => entry.id === sale.customerId);
    section.append(node('p', 'business-panel__finding', `${person?.name ?? sale.customerId} · ₹${sale.price}: ${sale.feedback}`));
  }
  const retry = action('Retry the round', onRetry);
  const back = action('Back to town', onClose);
  section.append(retry, back);
  retry.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

export function openCustomerStoryPanel(
  container: HTMLElement,
  state: GameState,
  onComplaint: (action: 'refund' | 'replace' | 'argue') => void,
  onBatch: (choice: BatchChoice) => void,
  onWeek: () => void,
  onClose: () => void,
) {
  const progress = state.customerStory!;
  if (progress.complaint !== 'resolved') {
    const name = STORY_CUSTOMERS.find((person) => person.id === progress.complaintBuyer)?.name ?? 'Your customer';
    const section = makeDialog(container, 'Chapter 7 · Something went wrong', `${name} reports a leaking lid`);
    const complaintSale = [...currentRoundSales(progress)].reverse().find((sale) => sale.customerId === progress.complaintBuyer && sale.outcome === 'sold');
    const complaintPrice = complaintSale?.price ?? state.venture?.price ?? 1200;
    section.append(node('p', 'business-panel__copy', `“The lid leaked in my bag and spoiled my notes.” This customer paid ₹${complaintPrice}. Choose how you will make this right.`));
    section.append(
      action(`Refund ₹${complaintPrice}`, () => onComplaint('refund')),
      action('Replace the box', () => onComplaint('replace')),
      action('Argue that it is not your fault (trust falls)', () => onComplaint('argue')),
      action('Back to town', onClose),
    );
    section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    return { dispose: () => section.remove() };
  }
  if (!progress.batchChoice) {
    const section = makeDialog(container, 'Chapter 7 · The batch is already running', 'Choose what to do with 100 boxes');
    section.append(node('p', 'business-panel__copy', 'The supplier has started making 100 boxes. Stop for ₹2,500, fix the seal in production for ₹6,500 and delay delivery, ship with a note and 15% discount, or recall after shipment.'));
    const choices: [BatchChoice, string][] = [
      ['stop', 'Stop the batch · pay ₹2,500'], ['fix', 'Fix it in production · pay ₹6,500 and delay'],
      ['ship', 'Ship as is · note and 15% discount'], ['recall', 'Recall later if complaints arrive'],
    ];
    for (const [choice, label] of choices) section.append(action(label, () => onBatch(choice)));
    section.append(action('Back to town', onClose));
    section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    return { dispose: () => section.remove() };
  }
  const week = progress.weeks.length;
  const section = makeDialog(container, `Chapter 7 · Week ${week + 1} of 3`, 'Batch decision results');
  section.append(node('p', 'business-panel__copy', `Your choice: ${BATCH_LABELS[progress.batchChoice!] ?? progress.batchChoice}. Cash ${formatRupees(state.money ?? 0)} · trust ${state.trust}.`));
  progress.weeks.forEach((record) => section.append(renderWeek(record)));
  section.append(action(`Resolve week ${week + 1}`, onWeek), action('Back to town', onClose));
  section.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  return { dispose: () => section.remove() };
}

function makeDialog(container: HTMLElement, title: string, aria: string): HTMLElement {
  const section = node('section', 'business-panel', '');
  section.setAttribute('role', 'dialog'); section.setAttribute('aria-modal', 'true'); section.setAttribute('aria-label', aria);
  section.append(node('h2', 'business-panel__title', title)); container.append(section); return section;
}
function action(label: string, handler: () => void): HTMLButtonElement {
  const button = node('button', 'business-panel__action', label); button.type = 'button'; button.addEventListener('click', handler); return button;
}
function renderWeek(record: StoryWeekRecord): HTMLElement {
  const section = node('section', 'business-panel__week', '');
  section.append(node('h3', 'business-panel__heading', `Week ${record.week}`));
  section.append(node('p', '', `Cash ${formatRupees(record.cashAfter)} · trust ${record.trustAfter} · returns ${record.returns}`));
  section.append(node('p', 'business-panel__muted', record.reason));
  return section;
}
