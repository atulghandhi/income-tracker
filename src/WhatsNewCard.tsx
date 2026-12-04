import { Sparkles, X } from "lucide-react";
import type { Feature } from "./features";

// The Dashboard's one-time "What's new" card for people who used the app before these features
// (docs/ACTUAL_FEATURES_PLAN.md §4): up to three lines, each with Show me. Never a modal.

type WhatsNewCardProps = {
  features: Feature[];
  onShow: (feature: Feature) => void;
  onDismiss: () => void;
};

export function WhatsNewCard({ features, onShow, onDismiss }: WhatsNewCardProps) {
  return (
    <section className="whatsNew" aria-label="What's new">
      <div className="whatsNewHead">
        <Sparkles size={15} aria-hidden="true" />
        <strong>What&rsquo;s new</strong>
        <button className="iconButton" type="button" aria-label="Dismiss what's new" data-tip="Got it" onClick={onDismiss}>
          <X size={15} />
        </button>
      </div>
      <ul>
        {features.map((feature) => (
          <li key={feature.id}>
            <div>
              <strong>{feature.whatsNew.title}</strong>
              <span>{feature.whatsNew.text}</span>
            </div>
            <button className="linkButton" type="button" onClick={() => onShow(feature)}>
              Show me
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
