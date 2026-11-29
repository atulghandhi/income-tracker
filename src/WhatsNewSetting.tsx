import { Sparkles } from "lucide-react";

// Settings → What's new: turns the Dashboard's What's new card off (docs/ACTUAL_FEATURES_PLAN.md §5).

export function WhatsNewSetting({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <article className="settingsPanel compactSetting reminderPanel" aria-label="What's new">
      <div className="panelTitleRow">
        <Sparkles size={17} />
        <h3>What&rsquo;s new</h3>
      </div>
      <div className="reminderNotifyRow">
        <span>
          <strong>Show what&rsquo;s new on the Dashboard</strong>
          <small>A short card when a feature you can use arrives. Each one shows once.</small>
        </span>
        <button
          className={on ? "switch on" : "switch"}
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Show what's new on the Dashboard"
          onClick={() => onChange(!on)}
        >
          <span />
        </button>
      </div>
    </article>
  );
}
