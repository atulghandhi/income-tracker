import { Clock3, X } from "lucide-react";
import type { PlanRef } from "./plans";

// Plans past their date (docs/PLANNED_VS_ACTUAL.md): they count in the budget but have moved no
// balance. The ledger asks once a day; the user marks them paid, lets plans count on their date
// from now on, or waits for a statement to replace them.

function namesOf(plans: PlanRef[]): string {
  const names = [...new Set(plans.map((plan) => plan.label.trim()).filter(Boolean))];
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

export function DuePlansCard({
  plans,
  monthsLabel,
  onMarkAll,
  onAlways,
  onDismiss,
}: {
  plans: PlanRef[];
  // "October and November", when any are outside the month on screen.
  monthsLabel?: string;
  onMarkAll: () => void;
  onAlways: () => void;
  onDismiss: () => void;
}) {
  const count = plans.length;
  return (
    <article className="nudgeCard duePlansCard" aria-label="Planned payments past their date">
      <div className="nudgeIcon" aria-hidden="true">
        <Clock3 size={18} />
      </div>
      <div className="nudgeBody">
        <strong>
          {count === 1 ? "1 planned transaction is" : `${count} planned transactions are`} past {count === 1 ? "its" : "their"} date
        </strong>
        <p>
          {namesOf(plans)}
          {monthsLabel ? ` (${monthsLabel})` : ""} count in your budget but haven&rsquo;t moved any balance. Mark {count === 1 ? "it" : "them"} paid if the money
          went, or import your statement and the bank rows take {count === 1 ? "its" : "their"} place.
        </p>
        <div className="buttonRow">
          <button className="commandButton" type="button" onClick={onMarkAll}>
            Mark {count === 1 ? "it" : "all"} paid
          </button>
          <button className="quietButton" type="button" onClick={onAlways}>
            Count them automatically
          </button>
        </div>
      </div>
      <button className="iconButton" type="button" onClick={onDismiss} aria-label="Not today" data-tip="Not today">
        <X size={15} />
      </button>
    </article>
  );
}

export function PlanSettingsPanel({ autoConfirm, onChange }: { autoConfirm: boolean; onChange: (on: boolean) => void }) {
  return (
    <article className="settingsPanel compactSetting reminderPanel planSettingsPanel" aria-label="Planned transactions">
      <div className="panelTitleRow">
        <Clock3 size={17} />
        <h3>Planned transactions</h3>
      </div>
      <p>
        Rows that repeat are copied into each new month as plans. They count in your budget straight away, but only move account balances once they
        happen: when you mark them paid, or your statement import replaces them.
      </p>
      <div className="reminderNotifyRow">
        <span>
          <strong>Count plans as paid on their date</strong>
          <small>For people who don&rsquo;t import statements: balances move on each plan&rsquo;s date without a click.</small>
        </span>
        <button
          className={autoConfirm ? "switch on" : "switch"}
          type="button"
          role="switch"
          aria-checked={autoConfirm}
          aria-label="Count plans as paid on their date"
          onClick={() => onChange(!autoConfirm)}
        >
          <span />
        </button>
      </div>
    </article>
  );
}
