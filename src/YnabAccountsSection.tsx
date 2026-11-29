import { defaultTypeForClass } from "./region";
import type { AccountClass } from "./types";
import type { YnabAccountDraft } from "./ynab";

// The accounts a YNAB register brings, at the top of the import review (YNAB_IMPORT_SPEC.md §7):
// each can be left out, or have its kind and balance corrected before anything is applied.

type YnabAccountsSectionProps = {
  drafts: YnabAccountDraft[];
  formatter: Intl.NumberFormat;
  privacy: boolean;
  onChange: (id: string, patch: Partial<YnabAccountDraft>) => void;
};

const CLASSES: Array<{ id: AccountClass; label: string }> = [
  { id: "cash", label: "Current account" },
  { id: "savings", label: "Savings" },
  { id: "investment", label: "Investment" },
  { id: "debt", label: "Card or loan" },
];

export function YnabAccountsSection({ drafts, formatter, privacy, onChange }: YnabAccountsSectionProps) {
  if (!drafts.length) return null;
  return (
    <section className="ynabAccounts" aria-label="Accounts from YNAB">
      <div className="ynabAccountsHead">
        <strong>Accounts from YNAB</strong>
        <span>Balances are as of each account&rsquo;s starting balance; the transactions below move them from there.</span>
      </div>
      <ul>
        {drafts.map((draft) => (
          <li key={draft.id} className={draft.include ? undefined : "excluded"}>
            <label className="budgetToggle">
              <input
                type="checkbox"
                checked={draft.include}
                aria-label={`Bring in ${draft.name}`}
                onChange={(event) => onChange(draft.id, { include: event.target.checked })}
              />
              <span className="ynabAccountName">{draft.name}</span>
            </label>
            <select
              aria-label={`What kind of account ${draft.name} is`}
              value={draft.accountClass}
              disabled={!draft.include}
              onChange={(event) => {
                const accountClass = event.target.value as AccountClass;
                onChange(draft.id, { accountClass, type: defaultTypeForClass(accountClass) });
              }}
            >
              {CLASSES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <b className={privacy ? "masked" : undefined}>{formatter.format(draft.balance)}</b>
            <em className={draft.matchExistingId ? "ynabBadge existing" : "ynabBadge"}>{draft.matchExistingId ? "Updates existing" : "New"}</em>
          </li>
        ))}
      </ul>
    </section>
  );
}
