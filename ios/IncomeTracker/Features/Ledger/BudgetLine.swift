import SwiftUI

/// A category's budget under its header in the ledger (docs/ACTUAL_FEATURES_PLAN.md, F2): a thin
/// bar that fills as the month's spending grows, amber from 85% and red when over, and what is
/// left. Budgets are set on the web; the iPhone shows them.
struct BudgetLine: View {
    var status: CategoryBudgetStatus
    var currency: CurrencyCode
    var isPrivate: Bool

    private var tint: Color {
        switch status.tone {
        case "danger": return .red
        case "warning": return .orange
        default: return .brandMint
        }
    }

    private var caption: String {
        if isPrivate { return status.remaining < 0 ? "Over budget" : "Within budget" }
        let available = formatMoney(status.limit + status.carried, currency: currency)
        return status.remaining < 0
            ? "\(formatMoney(-status.remaining, currency: currency)) over \(available)"
            : "\(formatMoney(status.remaining, currency: currency)) of \(available) left"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            GeometryReader { geometry in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.faint.opacity(0.2))
                    Capsule().fill(tint).frame(width: geometry.size.width * min(1, max(0, status.ratio)))
                }
            }
            .frame(height: 3)
            Text(caption)
                .font(.caption2)
                .foregroundStyle(status.remaining < 0 ? Color.red : Color.muted)
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Budget for \(status.category)")
        .accessibilityValue(caption)
    }
}
