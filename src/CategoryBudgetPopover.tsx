import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import type { BudgetEdit, CategoryBudgetStatus } from "./categoryBudgets";
import type { CategoryBudget } from "./types";

// The small form behind a ledger category's "Budget" button. Quiet by design: an amount, whether
// what is left carries over, and (once a budget exists) whether a change is for this month only.

type Props = {
  category: string;
  budget?: CategoryBudget;
  status?: CategoryBudgetStatus | null;
  // What the folder holds this month, offered as a starting figure for a new budget.
  suggested: number;
  monthLabel: string;
  symbol: string;
  formatter: Intl.NumberFormat;
  privacy: boolean;
  carryLabel: string;
  x: number;
  y: number;
  onSave: (edit: BudgetEdit) => void;
  onRemove: () => void;
  onClose: () => void;
};

export function CategoryBudgetPopover({
  category,
  budget,
  status,
  suggested,
  monthLabel,
  symbol,
  formatter,
  privacy,
  carryLabel,
  x,
  y,
  onSave,
  onRemove,
  onClose,
}: Props) {
  const ref = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const startAmount = status?.limit ?? budget?.amount ?? Math.ceil(suggested / 10) * 10;
  const [amount, setAmount] = useState(startAmount > 0 ? String(startAmount) : "");
  const [rollover, setRollover] = useState(Boolean(budget?.rollover));
  const [onlyThisMonth, setOnlyThisMonth] = useState(false);
  const value = Number(amount.replace(/[^0-9.]/g, ""));
  const valid = amount.trim() !== "" && Number.isFinite(value) && value >= 0;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    inputRef.current?.select();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }
    function onPointer(event: PointerEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    }
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      previous?.focus({ preventScroll: true });
    };
  }, [onClose]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid) return;
    onSave({ category, amount: value, rollover, onlyThisMonth });
  }

  const left = Math.max(12, Math.min(x, window.innerWidth - 292));
  const top = Math.max(12, Math.min(y, window.innerHeight - 300));

  return (
    <form
      ref={ref}
      className="budgetPopover"
      role="dialog"
      aria-label={`Budget for ${category}`}
      style={{ left, top } as CSSProperties}
      onSubmit={submit}
    >
      <div className="budgetPopoverTitle">
        <span>Monthly budget</span>
        <strong>{category}</strong>
      </div>
      <label className="budgetAmountField">
        <i aria-hidden="true">{symbol}</i>
        <input
          ref={inputRef}
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          aria-label="Amount per month"
          placeholder="0"
        />
        <em>a month</em>
      </label>
      {status && (
        <p className={privacy ? "budgetPopoverNote masked" : "budgetPopoverNote"}>
          {formatter.format(status.spent)} spent
          {status.planned > 0 ? `, ${formatter.format(status.planned)} planned` : ""}
          {status.carried !== 0
            ? `, ${formatter.format(Math.abs(status.carried))} ${status.carried > 0 ? "carried in" : "overspent last time"}`
            : ""}{" "}
          in {monthLabel}.
        </p>
      )}
      <label className="budgetToggle">
        <input
          type="checkbox"
          checked={rollover}
          onChange={(event) => setRollover(event.target.checked)}
        />
        <span>{carryLabel}</span>
      </label>
      {budget && (
        <label className="budgetToggle">
          <input
            type="checkbox"
            checked={onlyThisMonth}
            onChange={(event) => setOnlyThisMonth(event.target.checked)}
          />
          <span>Only change {monthLabel}</span>
        </label>
      )}
      <div className="budgetPopoverActions">
        {budget && (
          <button type="button" className="budgetRemove" onClick={onRemove}>
            Remove budget
          </button>
        )}
        <button type="submit" className="budgetSave" disabled={!valid}>
          {budget ? "Save" : "Set budget"}
        </button>
      </div>
    </form>
  );
}
