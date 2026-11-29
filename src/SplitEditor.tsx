import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { splitRemaining, validSplits } from "./splits";
import type { ExpenseEntry, SplitPart } from "./types";

// Splitting one transaction across categories (docs/ACTUAL_FEATURES_PLAN.md, F8): one Amazon order
// that was part food, part home. The amount left to assign updates as the parts are typed, and
// Save waits until they add up.

type SplitEditorProps = {
  expense: ExpenseEntry;
  categories: string[];
  symbol: string;
  formatter: Intl.NumberFormat;
  privacy: boolean;
  x: number;
  y: number;
  onSave: (parts: SplitPart[]) => void;
  onRemove?: () => void;
  onClose: () => void;
};

type Draft = { id: string; category: string; amount: string };

function startingParts(expense: ExpenseEntry): Draft[] {
  const existing = validSplits(expense);
  if (existing)
    return existing.map((part) => ({
      id: part.id,
      category: part.category,
      amount: String(part.amount),
    }));
  return [
    { id: "part-1", category: expense.category, amount: String(expense.amount) },
    { id: "part-2", category: "", amount: "" },
  ];
}

export function SplitEditor({
  expense,
  categories,
  symbol,
  formatter,
  privacy,
  x,
  y,
  onSave,
  onRemove,
  onClose,
}: SplitEditorProps) {
  const [parts, setParts] = useState<Draft[]>(() => startingParts(expense));
  const ref = useRef<HTMLDivElement>(null);
  const nextId = useRef(parts.length + 1);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelectorAll<HTMLInputElement>("input")[parts.length > 2 ? 0 : 2]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
      previous?.focus?.();
    };
    // Runs once: focus goes to the first empty part.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const numbers = parts.map((part) => ({
    ...part,
    value: Number(part.amount.replace(/[^0-9.]/g, "")),
  }));
  const remaining = splitRemaining(
    expense.amount,
    numbers.map((part) => ({ amount: part.value })),
  );
  const candidate: SplitPart[] = numbers.map((part) => ({
    id: part.id,
    category: part.category.trim(),
    amount: Math.round(part.value * 100) / 100,
  }));
  const valid = validSplits({ amount: expense.amount, splits: candidate }) !== null;
  const update = (index: number, patch: Partial<Draft>) =>
    setParts((current) => current.map((part, at) => (at === index ? { ...part, ...patch } : part)));

  // A part left blank takes what is left to assign, which its placeholder shows.
  const fillRemainder = (index: number) => {
    if (parts[index].amount.trim() || remaining <= 0) return;
    update(index, { amount: String(remaining) });
  };

  return (
    <div
      ref={ref}
      className="budgetPopover splitEditor"
      role="dialog"
      aria-label={`Split ${expense.name}`}
      style={{
        left: Math.max(12, Math.min(x, window.innerWidth - 332)),
        top: Math.max(12, Math.min(y, window.innerHeight - 360)),
      }}
    >
      <div className="budgetPopoverTitle">
        <span>Split across categories</span>
        <strong>
          {expense.name} ·{" "}
          <span className={privacy ? "masked" : undefined}>{formatter.format(expense.amount)}</span>
        </strong>
      </div>
      <ol className="splitParts">
        {parts.map((part, index) => (
          <li key={part.id}>
            <input
              className="splitCategory"
              aria-label={`Part ${index + 1} category`}
              list="split-editor-categories"
              placeholder="Category"
              value={part.category}
              onChange={(event) => update(index, { category: event.target.value })}
            />
            <span className="budgetAmountField splitAmount">
              <i>{symbol}</i>
              <input
                aria-label={`Part ${index + 1} amount`}
                inputMode="decimal"
                placeholder={!part.amount.trim() && remaining > 0 ? String(remaining) : "0"}
                value={part.amount}
                onBlur={() => fillRemainder(index)}
                onChange={(event) => update(index, { amount: event.target.value })}
              />
            </span>
            {parts.length > 2 && (
              <button
                className="iconButton"
                type="button"
                aria-label={`Remove part ${index + 1}`}
                onClick={() => setParts((current) => current.filter((_, at) => at !== index))}
              >
                <Trash2 size={14} />
              </button>
            )}
          </li>
        ))}
      </ol>
      <datalist id="split-editor-categories">
        {categories.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="splitFooterRow">
        {parts.length < 8 && (
          <button
            className="linkButton ruleAdd"
            type="button"
            onClick={() =>
              setParts((current) => [
                ...current,
                {
                  id: `part-${++nextId.current}`,
                  category: "",
                  amount: remaining > 0 ? String(remaining) : "",
                },
              ])
            }
          >
            <Plus size={14} /> Add a part
          </button>
        )}
        <span
          className={
            remaining === 0 ? "splitLeft done" : remaining < 0 ? "splitLeft over" : "splitLeft"
          }
          aria-live="polite"
        >
          {remaining === 0
            ? "Adds up"
            : remaining > 0
              ? `${privacy ? "Some" : formatter.format(remaining)} left to assign`
              : `${privacy ? "Some" : formatter.format(-remaining)} too much`}
        </span>
      </div>
      <div className="budgetPopoverActions">
        {onRemove && (
          <button className="budgetRemove" type="button" onClick={onRemove}>
            Undo split
          </button>
        )}
        <button
          className="budgetSave"
          type="button"
          disabled={!valid}
          onClick={() => onSave(candidate)}
        >
          Save split
        </button>
      </div>
    </div>
  );
}
