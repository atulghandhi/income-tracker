import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RuleDraft } from "./ruleApply";
import { conditionProblem, OPS_BY_FIELD, opLabel } from "./ruleConditions";
import type {
  Account,
  CategoryRule,
  RuleCondition,
  RuleConditionField,
  RuleConditionOp,
} from "./types";

// The sentence-style rule editor (docs/ACTUAL_FEATURES_PLAN.md, F5): "When name contains tesco and
// amount is over £50, set category to Groceries". One condition shows at first; more are behind
// "Add a condition", and the all/any choice appears only once there are two.

type RuleEditorProps = {
  rule?: CategoryRule;
  // Prefills a new rule's first condition ("name contains …").
  initialName?: string;
  initialCategory?: string;
  expenseCategories: string[];
  incomeCategories: string[];
  accounts: Account[];
  symbol: string;
  // Entries already in the ledger this draft would match, for the live preview.
  countMatches: (draft: RuleDraft) => number;
  onSave: (draft: RuleDraft, applyToPast: boolean) => void;
  onDelete?: () => void;
  onClose: () => void;
};

const FIELD_LABELS: Record<RuleConditionField, string> = {
  name: "Name",
  amount: "Amount",
  account: "Account",
  day: "Day of month",
};

function blankCondition(
  field: RuleConditionField = "name",
  accounts: Account[] = [],
): RuleCondition {
  if (field === "account") return { field, op: "is", value: accounts[0]?.id ?? "" };
  if (field === "name") return { field, op: "contains", value: "" };
  return { field, op: field === "amount" ? "gt" : "is", value: "" };
}

function valueFor(
  op: RuleConditionOp,
  field: RuleConditionField,
  previous: RuleCondition["value"],
): RuleCondition["value"] {
  if (op === "between") return Array.isArray(previous) ? previous : [String(previous ?? ""), ""];
  if (op === "oneOf" && field === "account")
    return Array.isArray(previous) ? previous : previous ? [String(previous)] : [];
  if (Array.isArray(previous))
    return field === "name" ? previous.join(", ") : String(previous[0] ?? "");
  return previous;
}

export function RuleEditor({
  rule,
  initialName,
  initialCategory,
  expenseCategories,
  incomeCategories,
  accounts,
  symbol,
  countMatches,
  onSave,
  onDelete,
  onClose,
}: RuleEditorProps) {
  const [conditions, setConditions] = useState<RuleCondition[]>(
    rule?.conditions?.length
      ? rule.conditions
      : [{ field: "name", op: "contains", value: initialName ?? rule?.pattern ?? "" }],
  );
  const [match, setMatch] = useState<"all" | "any">(rule?.match === "any" ? "any" : "all");
  const [kind, setKind] = useState<"expense" | "income">(
    rule?.kind === "income" ? "income" : "expense",
  );
  const [category, setCategory] = useState(rule?.category ?? initialCategory ?? "");
  const [rename, setRename] = useState(rule?.rename ?? "");
  const [applyToPast, setApplyToPast] = useState(true);
  const [tried, setTried] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    (dialogRef.current?.querySelector<HTMLElement>(".ruleConditions input") ?? dialogRef.current?.querySelector<HTMLElement>("select"))?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  const problems = conditions.map(conditionProblem);
  const categoryProblem = category.trim() ? null : "Choose a category.";
  const valid = problems.every((problem) => problem === null) && !categoryProblem;
  const draft: RuleDraft = { conditions, match, kind, category, rename };
  const matchCount = valid ? countMatches(draft) : null;

  const update = (index: number, patch: Partial<RuleCondition>) =>
    setConditions((current) =>
      current.map((condition, at) => (at === index ? { ...condition, ...patch } : condition)),
    );

  const changeField = (index: number, field: RuleConditionField) =>
    setConditions((current) =>
      current.map((condition, at) => (at === index ? blankCondition(field, accounts) : condition)),
    );

  const changeOp = (index: number, op: RuleConditionOp) =>
    setConditions((current) =>
      current.map((condition, at) =>
        at === index
          ? { ...condition, op, value: valueFor(op, condition.field, condition.value) }
          : condition,
      ),
    );

  const save = () => {
    setTried(true);
    if (!valid) return;
    onSave(draft, applyToPast);
  };

  const categories = kind === "income" ? incomeCategories : expenseCategories;

  return (
    <div
      className="modalBackdrop ruleEditorBackdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ruleEditor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rule-editor-title"
      >
        <header className="ruleEditorHeader">
          <h2 id="rule-editor-title">{rule ? "Edit rule" : "New rule"}</h2>
          <button className="iconButton" type="button" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="ruleSentence">
          <span className="ruleWord">When</span>
          {conditions.length > 1 && (
            <select
              className="ruleChip"
              aria-label="Which conditions must be true"
              value={match}
              onChange={(event) => setMatch(event.target.value === "any" ? "any" : "all")}
            >
              <option value="all">all of these are true</option>
              <option value="any">any of these is true</option>
            </select>
          )}
        </div>

        <ol className="ruleConditions">
          {conditions.map((condition, index) => (
            <li
              key={index}
              className={tried && problems[index] ? "ruleCondition invalid" : "ruleCondition"}
            >
              <div className="ruleConditionRow">
                <select
                  className="ruleChip"
                  aria-label={`Condition ${index + 1}: what to check`}
                  value={condition.field}
                  onChange={(event) => changeField(index, event.target.value as RuleConditionField)}
                >
                  {(Object.keys(FIELD_LABELS) as RuleConditionField[]).map((field) => (
                    <option
                      key={field}
                      value={field}
                      disabled={field === "account" && !accounts.length}
                    >
                      {FIELD_LABELS[field]}
                    </option>
                  ))}
                </select>
                <select
                  className="ruleChip"
                  aria-label={`Condition ${index + 1}: how to compare`}
                  value={condition.op}
                  onChange={(event) => changeOp(index, event.target.value as RuleConditionOp)}
                >
                  {OPS_BY_FIELD[condition.field].map((op) => (
                    <option key={op} value={op}>
                      {opLabel(condition.field, op).replace(
                        /^(name|amount|account|day of the month) /,
                        "",
                      )}
                    </option>
                  ))}
                </select>
                {conditionValueInput(condition, index, accounts, symbol, (value) =>
                  update(index, { value }),
                )}
                {conditions.length > 1 && (
                  <button
                    className="iconButton"
                    type="button"
                    aria-label={`Remove condition ${index + 1}`}
                    onClick={() =>
                      setConditions((current) => current.filter((_, at) => at !== index))
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              {tried && problems[index] && <p className="ruleProblem">{problems[index]}</p>}
              {condition.field === "name" &&
                condition.op === "matches" &&
                !(tried && problems[index]) && (
                  <p className="ruleHint">
                    A regular expression, ignoring case. For example: ^tfl|oyster
                  </p>
                )}
            </li>
          ))}
        </ol>
        {conditions.length < 6 && (
          <button
            className="linkButton ruleAdd"
            type="button"
            onClick={() => setConditions((current) => [...current, blankCondition("amount")])}
          >
            <Plus size={14} /> Add a condition
          </button>
        )}

        <div className="ruleSentence ruleThen">
          <span className="ruleWord">then treat it as</span>
          <select
            className="ruleChip"
            aria-label="Spending or income"
            value={kind}
            onChange={(event) => setKind(event.target.value === "income" ? "income" : "expense")}
          >
            <option value="expense">spending</option>
            <option value="income">income</option>
          </select>
          <span className="ruleWord">in</span>
          <input
            className={
              tried && categoryProblem ? "ruleChip ruleInput invalid" : "ruleChip ruleInput"
            }
            aria-label="Category"
            list="rule-editor-categories"
            placeholder="Category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <datalist id="rule-editor-categories">
            {categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
        <div className="ruleSentence">
          <span className="ruleWord">and call it</span>
          <input
            className="ruleChip ruleInput"
            aria-label="New name (optional)"
            placeholder="its own name (optional)"
            value={rename}
            onChange={(event) => setRename(event.target.value)}
          />
        </div>

        <footer className="ruleEditorFooter">
          <p className="ruleMatchCount" aria-live="polite">
            {matchCount === null
              ? "Finish the rule to see what it matches."
              : matchCount === 0
                ? "Nothing in your ledger matches yet. It will apply to future imports."
                : `Matches ${matchCount} transaction${matchCount === 1 ? "" : "s"} already in your ledger.`}
          </p>
          {matchCount !== null && matchCount > 0 && (
            <label className="budgetToggle">
              <input
                type="checkbox"
                checked={applyToPast}
                onChange={(event) => setApplyToPast(event.target.checked)}
              />
              Sort the ones nobody sorted by hand
            </label>
          )}
          <div className="budgetPopoverActions">
            {onDelete && (
              <button className="budgetRemove" type="button" onClick={onDelete}>
                Delete rule
              </button>
            )}
            <button className="ruleCancel" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="budgetSave" type="button" onClick={save}>
              Save rule
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function conditionValueInput(
  condition: RuleCondition,
  index: number,
  accounts: Account[],
  symbol: string,
  onChange: (value: RuleCondition["value"]) => void,
) {
  const label = `Condition ${index + 1}: value`;
  if (condition.field === "account") {
    if (condition.op === "oneOf") {
      const chosen = (Array.isArray(condition.value) ? condition.value : [condition.value]).map(
        String,
      );
      return (
        <div className="ruleAccounts" role="group" aria-label={label}>
          {accounts.map((account) => (
            <label key={account.id} className="budgetToggle">
              <input
                type="checkbox"
                checked={chosen.includes(account.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...chosen, account.id]
                      : chosen.filter((id) => id !== account.id),
                  )
                }
              />
              {account.name}
            </label>
          ))}
        </div>
      );
    }
    return (
      <select
        className="ruleChip"
        aria-label={label}
        value={String(condition.value)}
        onChange={(event) => onChange(event.target.value)}
      >
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </select>
    );
  }
  const numeric = condition.field !== "name";
  const prefix = condition.field === "amount" ? symbol : undefined;
  if (condition.op === "between") {
    const [low, high] = Array.isArray(condition.value) ? condition.value : [condition.value, ""];
    return (
      <span className="ruleBetween">
        {numberField(`${label} from`, low, prefix, (value) => onChange([value, high ?? ""]))}
        <span className="ruleWord">and</span>
        {numberField(`${label} to`, high, prefix, (value) => onChange([low ?? "", value]))}
      </span>
    );
  }
  if (numeric) return numberField(label, condition.value, prefix, onChange);
  return (
    <input
      className="ruleChip ruleInput"
      aria-label={label}
      placeholder={
        condition.op === "oneOf"
          ? "tesco, sainsburys, aldi"
          : condition.op === "matches"
            ? "^tesco"
            : "tesco"
      }
      value={String(condition.value ?? "")}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function numberField(
  label: string,
  value: unknown,
  prefix: string | undefined,
  onChange: (value: string) => void,
) {
  return (
    <span className="ruleChip ruleNumber">
      {prefix && <i>{prefix}</i>}
      <input
        aria-label={label}
        inputMode="decimal"
        value={String(value ?? "")}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}
