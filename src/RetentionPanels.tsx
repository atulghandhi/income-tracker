import { useState } from "react";
import { BellRing, CalendarPlus, ChevronRight, Landmark, Smartphone, X } from "lucide-react";
import { BANK_GUIDES } from "./generated/bankGuides";
import {
  bankGuideUrl,
  bankName,
  buildDebtRemindersIcs,
  buildReminderIcs,
  googleCalendarDebtReminderUrl,
  googleCalendarReminderUrl,
  type DebtReminder,
} from "./retention";

const GROUPS = [...new Set(BANK_GUIDES.map((bank) => bank.group))];

export function BankSelect({ value, onChange, id = "bank-select" }: { value: string; onChange: (slug: string) => void; id?: string }) {
  return (
    <label className="selectField">
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-label="Your bank">
        <option value="">Choose your bank…</option>
        {GROUPS.map((group) => (
          <optgroup label={group} key={group}>
            {BANK_GUIDES.filter((bank) => bank.group === group).map((bank) => (
              <option value={bank.slug} key={bank.slug}>
                {bank.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

// Accounts panel: every debt's due day as a repeating calendar event, built from the accounts
// themselves, so changing a due day here is all it takes to get a corrected reminder.
export function DebtRemindersPanel({
  reminders,
  onDownloadIcs,
  onReminderAdded,
}: {
  reminders: DebtReminder[];
  onDownloadIcs: (fileName: string, contents: string) => void;
  onReminderAdded: (method: "ics" | "google") => void;
}) {
  if (!reminders.length) return null;
  return (
    <article className="miniPanel debtRemindersPanel" aria-label="Payment reminders">
      <div className="panelTitleRow">
        <CalendarPlus size={17} />
        <h3>Payment reminders</h3>
      </div>
      <p>A repeating calendar event for each debt on its due day, with an alert two days before.</p>
      <ul className="debtReminderList">
        {reminders.map((reminder) => (
          <li key={reminder.id}>
            <span>
              <strong>{reminder.name}</strong>
              <small>
                Due on the {reminder.dueDay}
                {ordinalSuffix(reminder.dueDay)}
                {reminder.amountLabel ? ` · ${reminder.amountLabel}` : ""}
              </small>
            </span>
            <a
              className="commandButton"
              href={googleCalendarDebtReminderUrl({ reminder })}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Add ${reminder.name} to Google Calendar`}
              onClick={() => onReminderAdded("google")}
            >
              Google Calendar
            </a>
          </li>
        ))}
      </ul>
      <div className="buttonRow">
        <button
          className="commandButton"
          type="button"
          onClick={() => {
            onDownloadIcs("income-tracker-payment-reminders.ics", buildDebtRemindersIcs({ reminders }));
            onReminderAdded("ics");
          }}
        >
          <CalendarPlus size={16} />
          Add all to calendar
        </button>
      </div>
      <small className="panelHint">Works with Apple Calendar, Outlook and Google. Changed a due day? Add them again and the events update.</small>
    </article>
  );
}

function ordinalSuffix(day: number) {
  if (day % 100 >= 11 && day % 100 <= 13) return "th";
  return day % 10 === 1 ? "st" : day % 10 === 2 ? "nd" : day % 10 === 3 ? "rd" : "th";
}

// Settings panel: pick a bank and a day of the month, then add a repeating
// calendar event (ICS download or Google Calendar). No backend, no emails.
export function MonthlyReminderPanel({
  bankSlug,
  onBankChange,
  onDownloadIcs,
  onReminderAdded,
  notify,
}: {
  bankSlug: string;
  onBankChange: (slug: string) => void;
  onDownloadIcs: (fileName: string, contents: string) => void;
  onReminderAdded: (method: "ics" | "google") => void;
  // The month-end browser notification. Left out where the browser has no notifications.
  notify?: { on: boolean; blocked: boolean; onChange: (on: boolean) => void };
}) {
  const [day, setDay] = useState(2);

  return (
    <article className="settingsPanel compactSetting reminderPanel" aria-label="Monthly reminder">
      <div className="panelTitleRow">
        <CalendarPlus size={17} />
        <h3>Monthly reminder</h3>
      </div>
      <p>Put a repeating event in your calendar to import last month&rsquo;s statement. Ten minutes, once a month, and the budget stays alive.</p>
      <BankSelect value={bankSlug} onChange={onBankChange} id="reminder-bank" />
      <label className="selectField">
        <select value={day} onChange={(event) => setDay(Number(event.target.value))} aria-label="Day of the month">
          {Array.from({ length: 28 }, (_, index) => index + 1).map((value) => (
            <option value={value} key={value}>
              On the {value}
              {value === 1 || value === 21 ? "st" : value === 2 || value === 22 ? "nd" : value === 3 || value === 23 ? "rd" : "th"} of each month
            </option>
          ))}
        </select>
      </label>
      <div className="buttonRow">
        <button
          className="commandButton"
          type="button"
          onClick={() => {
            onDownloadIcs("income-tracker-monthly-reminder.ics", buildReminderIcs({ dayOfMonth: day, bankSlug }));
            onReminderAdded("ics");
          }}
        >
          <CalendarPlus size={16} />
          Add to calendar
        </button>
        <a
          className="commandButton"
          href={googleCalendarReminderUrl({ dayOfMonth: day, bankSlug })}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onReminderAdded("google")}
        >
          Google Calendar
        </a>
      </div>
      {notify && (
        <div className="reminderNotifyRow">
          <span>
            <strong>Browser notification</strong>
            <small>
              {notify.blocked
                ? "Your browser is blocking notifications from this site. Allow them in the site settings to turn this on."
                : "A nudge at the end of each month, whenever the app is open in a tab or installed."}
            </small>
          </span>
          <button
            className={notify.on ? "switch on" : "switch"}
            type="button"
            role="switch"
            aria-checked={notify.on}
            aria-label="Month-end browser notification"
            disabled={notify.blocked && !notify.on}
            onClick={() => notify.onChange(!notify.on)}
          >
            <span />
          </button>
        </div>
      )}
      <small className="panelHint">
        The event links to the {bankSlug ? `${bankName(bankSlug)} export guide` : "bank export guides"}. Works with Apple Calendar, Outlook and Google.
      </small>
    </article>
  );
}

// Dashboard card shown when a new month has started and last month's statement
// has not been imported yet.
export function NewMonthNudge({
  bankSlug,
  previousMonthLabel,
  onBankChange,
  onImport,
  onDismiss,
  onGuideOpened,
}: {
  bankSlug: string;
  previousMonthLabel: string;
  onBankChange: (slug: string) => void;
  onImport: () => void;
  onDismiss: () => void;
  onGuideOpened: () => void;
}) {
  return (
    <article className="nudgeCard" aria-label="New month reminder">
      <div className="nudgeIcon" aria-hidden="true">
        <Landmark size={18} />
      </div>
      <div className="nudgeBody">
        <strong>New month. Import {previousMonthLabel}&rsquo;s statement.</strong>
        <p>
          Export {previousMonthLabel} from {bankSlug ? bankName(bankSlug) : "your bank"} as a CSV or PDF statement and drop it in. Duplicates and transfers
          are skipped automatically.
        </p>
        {!bankSlug && <BankSelect value={bankSlug} onChange={onBankChange} id="nudge-bank" />}
        <div className="buttonRow">
          <button className="commandButton" type="button" onClick={onImport}>
            Import statement
          </button>
          <a className="quietButton" href={bankGuideUrl(bankSlug)} target="_blank" rel="noopener noreferrer" onClick={onGuideOpened}>
            Export guide
            <ChevronRight size={14} />
          </a>
        </div>
      </div>
      <button className="iconButton" type="button" onClick={onDismiss} aria-label="Dismiss for this month" data-tip="Not this month">
        <X size={15} />
      </button>
    </article>
  );
}

// Ledger card shown once, after the first statement import: offers the month-end notification.
export function NotifyOptInCard({ onEnable, onDismiss }: { onEnable: () => void; onDismiss: () => void }) {
  return (
    <article className="nudgeCard" aria-label="Month-end reminder">
      <div className="nudgeIcon" aria-hidden="true">
        <BellRing size={18} />
      </div>
      <div className="nudgeBody">
        <strong>Want a nudge at the end of each month?</strong>
        <p>We&rsquo;ll send a browser notification when it&rsquo;s time to import the month&rsquo;s statement. Nothing else, and you can turn it off in Settings.</p>
        <div className="buttonRow">
          <button className="commandButton" type="button" onClick={onEnable}>
            Turn on reminders
          </button>
          <button className="quietButton" type="button" onClick={onDismiss}>
            No thanks
          </button>
        </div>
      </div>
      <button className="iconButton" type="button" onClick={onDismiss} aria-label="No thanks" data-tip="No thanks">
        <X size={15} />
      </button>
    </article>
  );
}

// Install banner: uses the browser's install prompt where available, and falls
// back to Add to Home Screen instructions on iOS Safari.
export function InstallBanner({ mode, onInstall, onDismiss }: { mode: "prompt" | "ios"; onInstall: () => void; onDismiss: () => void }) {
  return (
    <article className="nudgeCard installCard" aria-label="Install the app">
      <div className="nudgeIcon" aria-hidden="true">
        <Smartphone size={18} />
      </div>
      <div className="nudgeBody">
        <strong>Keep it one tap away.</strong>
        {mode === "prompt" ? (
          <p>Install The Income Tracker as an app. It opens instantly, works offline, and your ledger stays on this device.</p>
        ) : (
          <p>
            Add it to your Home Screen: tap the Share button in Safari, then <em>Add to Home Screen</em>. It opens like an app and works offline.
          </p>
        )}
        {mode === "prompt" && (
          <div className="buttonRow">
            <button className="commandButton" type="button" onClick={onInstall}>
              <Smartphone size={16} />
              Install app
            </button>
          </div>
        )}
      </div>
      <button className="iconButton" type="button" onClick={onDismiss} aria-label="Dismiss install suggestion" data-tip="Not now">
        <X size={15} />
      </button>
    </article>
  );
}
