import './firstProduct.css';
import { chapterOf } from '../sim/chapters';
import {
  placeFirstOrder,
  planSummary,
  sampleSupplier,
  selectSupplier,
  updatePlan,
} from '../sim/chapter4';
import { SUPPLIERS, type Supplier } from '../sim/product';
import type { GameState } from '../sim/save';
import { formatRupees } from './format';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function formatReturns(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(1);
}

function qualityLabel(leakRate: number): string {
  if (leakRate <= 0.05) return 'strong';
  if (leakRate <= 0.1) return 'promising';
  return 'risky';
}

export function openFirstProduct(
  container: HTMLElement,
  initial: GameState,
  onChange: (state: GameState) => void,
  onClose: () => void,
): { dispose(): void } {
  let state = initial;
  const section = el('section', 'product-panel');
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-modal', 'true');
  section.setAttribute('aria-label', 'Build the first product');
  container.append(section);

  const finish = (lesson?: string) => {
    section.replaceChildren();
    section.append(el('h2', 'product-panel__title', 'First order placed'));
    section.append(el('p', 'product-panel__money', `Money left: ${formatRupees(state.money ?? 0)}`));
    if (state.venture) {
      const supplier = SUPPLIERS.find((item) => item.id === state.venture!.supplier)!;
      section.append(el('p', 'product-panel__receipt', `${state.venture.units} boxes from ${supplier.name} at ${formatRupees(supplier.unitCost)} each.`));
    }
    if (lesson) section.append(el('p', 'product-panel__lesson', lesson));
    const back = el('button', 'product-panel__back', 'Back to town');
    back.type = 'button';
    back.addEventListener('click', onClose);
    section.append(back);
    back.focus({ preventScroll: true });
  };

  if (chapterOf(state) === 'product-done') {
    finish(state.venture ? lessonFor(state.venture, SUPPLIERS.find((supplier) => supplier.id === state.venture!.supplier)!) : undefined);
  } else {
    const close = el('button', 'product-panel__back product-panel__back--top', 'Back to town');
    close.type = 'button';
    close.addEventListener('click', onClose);
    const title = el('h2', 'product-panel__title', 'Build the first product');
    const intro = el('p', 'product-panel__intro', 'Choose a supplier, check a sample if you want, then place a careful first order.');
    const money = el('p', 'product-panel__money');
    const supplierHeading = el('h3', 'product-panel__heading', '1. Choose a supplier');
    const supplierList = el('div', 'product-panel__suppliers');
    const detail = el('div', 'product-panel__detail');
    const status = el('p', 'product-panel__status');
    status.setAttribute('role', 'status');
    section.append(close, title, intro, money, supplierHeading, supplierList, detail, status);

    function refreshMoney(): void {
      money.textContent = `Available money: ${formatRupees(state.money ?? 0)}`;
    }

    function renderSupplierButtons(): void {
      supplierList.replaceChildren();
      for (const supplier of SUPPLIERS) {
        const picked = state.venture?.supplier === supplier.id;
        const choice = el(
          'button',
          `product-panel__supplier${picked ? ' is-selected' : ''}`,
          `${supplier.name} · ${formatRupees(supplier.unitCost)}/box · minimum ${supplier.minOrder} · ${supplier.deliveryDays} days`,
        );
        choice.type = 'button';
        choice.setAttribute('aria-pressed', String(picked));
        choice.addEventListener('click', () => {
          state = selectSupplier(state, supplier.id);
          onChange(state);
          status.textContent = '';
          renderSupplierButtons();
          renderDetail();
          supplierList.querySelector<HTMLButtonElement>('.is-selected')?.focus({ preventScroll: true });
        });
        supplierList.append(choice);
      }
    }

    function renderDetail(): void {
      detail.replaceChildren();
      const venture = state.venture;
      if (!venture) {
        detail.append(el('p', 'product-panel__muted', 'Choose a supplier to see the order planner.'));
        return;
      }
      const supplier = SUPPLIERS.find((item) => item.id === venture.supplier)!;
      detail.append(el('h3', 'product-panel__heading', '2. Check quality (optional)'));
      if (venture.sampled) {
        detail.append(el('p', 'product-panel__quality', `Sample result: ${qualityLabel(supplier.leakRate)} quality; about ${Math.round(supplier.leakRate * 100)}% of boxes may leak.`));
      } else {
        detail.append(el('p', 'product-panel__muted', 'No sample purchased. Quality is unverified, so you would be ordering blind.'));
        const sample = el('button', 'product-panel__sample', 'Pay ₹500 and test a sample');
        sample.type = 'button';
        sample.disabled = (state.money ?? 0) < 500;
        sample.addEventListener('click', () => {
          const result = sampleSupplier(state);
          state = result.state;
          onChange(state);
          status.textContent = result.message;
          refreshMoney();
          renderSupplierButtons();
          renderDetail();
          supplierList.querySelector<HTMLButtonElement>('.is-selected')?.focus({ preventScroll: true });
        });
        detail.append(sample);
        if ((state.money ?? 0) < 500) detail.append(el('p', 'product-panel__muted', 'You need ₹500 available for a sample.'));
      }

      detail.append(el('h3', 'product-panel__heading', '3. Set quantity and selling price'));
      const fields = el('div', 'product-panel__fields');
      const unitsLabel = el('label', 'product-panel__field', 'Boxes to order');
      const units = el('input', 'product-panel__input');
      units.type = 'number';
      units.min = '0';
      units.step = '1';
      units.inputMode = 'numeric';
      units.value = String(venture.units);
      unitsLabel.append(units);
      const priceLabel = el('label', 'product-panel__field', 'Selling price per box (₹)');
      const price = el('input', 'product-panel__input');
      price.type = 'number';
      price.min = '0';
      price.step = '1';
      price.inputMode = 'numeric';
      price.value = String(venture.price);
      priceLabel.append(price);
      fields.append(unitsLabel, priceLabel);
      detail.append(fields);

      const summary = el('dl', 'product-panel__summary');
      summary.setAttribute('aria-live', 'polite');
      const costTerm = el('dt', '', 'Order cost');
      const costValue = el('dd', '', '');
      const returnsTerm = el('dt', '', 'Expected returns');
      const returnsValue = el('dd', '', '');
      const marginTerm = el('dt', '', 'Expected margin');
      const marginValue = el('dd', '', '');
      summary.append(costTerm, costValue, returnsTerm, returnsValue, marginTerm, marginValue);
      const warnings = el('ul', 'product-panel__warnings');
      const confirm = el('button', 'product-panel__confirm', 'Confirm order');
      confirm.type = 'button';
      detail.append(summary, warnings, confirm);

      function updateSummary(): void {
        const current = state.venture;
        if (!current) return;
        const result = planSummary(state);
        if (!result) return;
        costValue.textContent = formatRupees(result.cost);
        // Quality is only known after a sample; otherwise the player orders blind.
        returnsValue.textContent = current.sampled ? `${formatReturns(result.returns)} boxes` : 'Unknown without a sample';
        marginValue.textContent = current.sampled ? formatRupees(result.margin) : 'Unknown without a sample';
        warnings.replaceChildren();
        result.warnings.filter((warning) => current.sampled || !/los/i.test(warning)).forEach((warning) => warnings.append(el('li', '', warning)));
      }

      const update = () => {
        const n = units.valueAsNumber;
        const p = price.valueAsNumber;
        if (!Number.isSafeInteger(n) || !Number.isSafeInteger(p) || n < 0 || p < 0) {
          status.textContent = 'Enter whole numbers of boxes and rupees.';
          return;
        }
        state = updatePlan(state, n, p);
        onChange(state);
        status.textContent = '';
        updateSummary();
      };
      units.addEventListener('input', update);
      price.addEventListener('input', update);
      confirm.addEventListener('click', () => {
        const result = placeFirstOrder(state);
        if (!result.ok) {
          status.textContent = result.reason;
          return;
        }
        state = result.state;
        onChange(state);
        finish(result.lesson);
      });
      updateSummary();
    }

    refreshMoney();
    renderSupplierButtons();
    renderDetail();
    close.focus({ preventScroll: true });
  }

  return { dispose: () => section.remove() };
}

function lessonFor(venture: GameState['venture'], supplier: Supplier): string {
  if (!venture) return '';
  return venture.sampled
    ? `Each box cost ₹${supplier.unitCost}. Your sample suggested ${Math.round(supplier.leakRate * 100)}% may leak; check quality and account for returns when setting your price.`
    : `Each box cost ₹${supplier.unitCost}. You ordered blind, so inspect the batch and check quality before selling.`;
}
