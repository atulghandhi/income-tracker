import { Sparkles } from "lucide-react";
import { useState } from "react";
import { formatMonth } from "./finance";
import type { YnabPlan } from "./ynab";

// What a YNAB Plan.csv brings (YNAB_IMPORT_SPEC.md §5): its categories, for the import review,
// and, now that the app has budgets, the option to turn the latest month's assigned amounts into
// budgets. Nothing is applied until the person says so.

type YnabPlanDialogProps = {
  plan: YnabPlan;
  formatter: Intl.NumberFormat;
  // Categories that already have a budget here, which the plan leaves alone.
  budgeted: string[];
  onApply: (setBudgets: boolean) => void;
  onClose: () => void;
};

export function YnabPlanDialog({ plan, formatter, budgeted, onApply, onClose }: YnabPlanDialogProps) {
  const assignable = Object.entries(plan.assigned).filter(([category]) => !budgeted.some((name) => name.toLowerCase() === category.toLowerCase()));
  const [setBudgets, setSetBudgets] = useState(assignable.length > 0);
  const groupNames = Object.keys(plan.groups);
  return (
    <div className="modalBackdrop mergeBackdrop" role="presentation">
      <div className="mergeModal ynabPlanDialog" role="dialog" aria-modal="true" aria-labelledby="ynab-plan-title">
        <div className="mergeModalIcon">
          <Sparkles size={24} />
        </div>
        <h2 id="ynab-plan-title">Your YNAB plan</h2>
        <p>
          {plan.categories.length} categories in {groupNames.length} group{groupNames.length === 1 ? "" : "s"}. They&rsquo;ll be offered when you review
          your YNAB transactions.
        </p>
        <ul className="ynabPlanGroups">
          {groupNames.map((group) => (
            <li key={group}>
              <strong>{group}</strong>
              <span>{plan.groups[group].join(", ")}</span>
            </li>
          ))}
        </ul>
        {assignable.length > 0 && plan.latestMonth && (
          <label className="budgetToggle ynabPlanBudgets">
            <input type="checkbox" checked={setBudgets} onChange={(event) => setSetBudgets(event.target.checked)} />
            <span>
              Set budgets from {formatMonth(plan.latestMonth)}&rsquo;s assigned amounts ({assignable.length} categor{assignable.length === 1 ? "y" : "ies"},{" "}
              {formatter.format(assignable.reduce((sum, [, amount]) => sum + amount, 0))} a month)
            </span>
          </label>
        )}
        <p className="budgetPopoverNote">Next, import Register.csv for your accounts and transactions.</p>
        <div className="budgetPopoverActions">
          <button className="ruleCancel" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="budgetSave" type="button" onClick={() => onApply(setBudgets && assignable.length > 0)}>
            Use this plan
          </button>
        </div>
      </div>
    </div>
  );
}
