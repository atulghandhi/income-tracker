// ActualFeatures.swift
// The iOS side of the features taken from Actual Budget (docs/ACTUAL_FEATURES_PLAN.md):
// split transactions and tags (src/splits.ts), category budgets (src/categoryBudgets.ts) and
// rule conditions (src/ruleConditions.ts). Each function mirrors its TypeScript namesake so the two
// apps total, budget and categorise the same way. Foundation only.

import Foundation

// MARK: - Splits

/// The parts, when they make a valid split: two or more, each with a category and a positive amount,
/// adding up to the transaction.
public func validSplits(amount: Double, splits: [SplitPart]?) -> [SplitPart]? {
    guard let parts = splits, parts.count >= 2 else { return nil }
    guard parts.allSatisfy({ !$0.category.trimmingCharacters(in: .whitespaces).isEmpty && $0.amount > 0 }) else { return nil }
    let sum = parts.reduce(0) { $0 + $1.amount }
    return abs(sum - amount) < 0.005 ? parts : nil
}

func normalizeSplits(_ raw: [SplitPart]?, amount: Double) -> [SplitPart]? {
    guard let raw else { return nil }
    let parts = raw.enumerated().map { index, part in
        SplitPart(
            id: part.id.isEmpty ? "part-\(index + 1)" : part.id,
            category: part.category.trimmingCharacters(in: .whitespaces),
            amount: (part.amount * 100).rounded() / 100,
            note: part.note?.trimmingCharacters(in: .whitespaces).isEmpty == false ? part.note : nil
        )
    }
    return validSplits(amount: amount, splits: parts)
}

extension ExpenseEntry {
    public var isSplit: Bool { validSplits(amount: amount, splits: splits) != nil }

    /// What the transaction adds to each category: its parts, or all of it to its own category.
    public var parts: [(category: String, amount: Double)] {
        guard let parts = validSplits(amount: amount, splits: splits) else {
            return [(category.trimmingCharacters(in: .whitespaces), amount)]
        }
        return parts.map { ($0.category.trimmingCharacters(in: .whitespaces), $0.amount) }
    }

    /// How much of the transaction belongs to a category.
    public func partAmount(in category: String) -> Double {
        let key = category.trimmingCharacters(in: .whitespaces).lowercased()
        let total = parts.filter { $0.category.lowercased() == key }.reduce(0) { $0 + $1.amount }
        return (total * 100).rounded() / 100
    }
}

/// Spending by category for a month, counting split parts where they belong.
public func categoryTotals(_ expenses: [ExpenseEntry]) -> [String: Double] {
    var totals: [String: Double] = [:]
    for expense in expenses {
        for part in expense.parts where !part.category.isEmpty {
            totals[part.category, default: 0] += part.amount
        }
    }
    return totals.mapValues { ($0 * 100).rounded() / 100 }
}

// MARK: - Tags

func normalizeTag(_ tag: String) -> String {
    var value = tag.trimmingCharacters(in: .whitespaces)
    if value.hasPrefix("#") { value.removeFirst() }
    return value.lowercased()
}

func normalizeTags(_ raw: [String]?) -> [String]? {
    guard let raw else { return nil }
    var seen: [String] = []
    for tag in raw.map(normalizeTag) where !tag.isEmpty && !seen.contains(tag) { seen.append(tag) }
    return seen.isEmpty ? nil : seen
}

private let tagPattern = try! NSRegularExpression(pattern: "(?:^|\\s)#([\\p{L}\\p{N}][\\p{L}\\p{N}_-]*)")

/// "#words" in a name, lowercased.
public func parseTags(_ text: String?) -> [String] {
    guard let text, !text.isEmpty else { return [] }
    let range = NSRange(text.startIndex..., in: text)
    var tags: [String] = []
    for match in tagPattern.matches(in: text, range: range) {
        guard let tagRange = Range(match.range(at: 1), in: text) else { continue }
        let tag = normalizeTag(String(text[tagRange]))
        if !tags.contains(tag) { tags.append(tag) }
    }
    return tags
}

public func entryTags(name: String, tags: [String]?) -> [String] {
    var all = (tags ?? []).map(normalizeTag)
    for tag in parseTags(name) where !all.contains(tag) { all.append(tag) }
    return all
}

// MARK: - Category budgets

public struct CategoryBudgetStatus: Hashable, Sendable {
    public let budgetId: String
    public let category: String
    public let limit: Double
    public let carried: Double
    public let spent: Double
    public let remaining: Double
    /// Spent over what is available (limit + carried), for the bar.
    public let ratio: Double
    /// "good", "warning" (from 85%) or "danger" (over).
    public let tone: String
}

private func budgetKey(_ category: String) -> String {
    category.trimmingCharacters(in: .whitespaces).lowercased()
}

func budgetLimit(_ budget: CategoryBudget, monthKey: String) -> Double? {
    guard monthKey >= budget.startMonth else { return nil }
    return budget.overrides?[monthKey] ?? budget.amount
}

/// Spent in a category in a month. This build does not read plans (the web's `planned` flag is
/// carried untouched), so a planned row counts as spent here.
func categorySpent(_ month: MonthBudget?, category: String) -> Double {
    guard let month else { return 0 }
    let total = month.expenses.reduce(0) { $0 + $1.partAmount(in: category) }
    return (total * 100).rounded() / 100
}

private func shiftMonthKey(_ monthKey: String, by offset: Int) -> String {
    let parts = monthKey.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 2 else { return monthKey }
    let index = parts[0] * 12 + (parts[1] - 1) + offset
    return String(format: "%04d-%02d", index / 12, index % 12 + 1)
}

func budgetCarriedInto(_ budget: CategoryBudget, months: [String: MonthBudget], monthKey: String) -> Double {
    guard budget.rollover == true else { return 0 }
    var key = max(shiftMonthKey(monthKey, by: -12), budget.startMonth)
    var carried = 0.0
    while key < monthKey {
        if let limit = budgetLimit(budget, monthKey: key), let month = months[key] {
            carried += limit - categorySpent(month, category: budget.category)
        }
        key = shiftMonthKey(key, by: 1)
    }
    return (carried * 100).rounded() / 100
}

/// The month's budgets with what is left, highest share used first. Mirrors monthBudgetStatuses.
public func monthBudgetStatuses(_ state: LedgerState, monthKey: String) -> [CategoryBudgetStatus] {
    (state.categoryBudgets ?? []).compactMap { budget -> CategoryBudgetStatus? in
        guard let limit = budgetLimit(budget, monthKey: monthKey) else { return nil }
        let carried = budgetCarriedInto(budget, months: state.months, monthKey: monthKey)
        let spent = categorySpent(state.months[monthKey], category: budget.category)
        let available = limit + carried
        let remaining = ((available - spent) * 100).rounded() / 100
        let ratio = available > 0 ? spent / available : (spent > 0 ? 1 : 0)
        let tone = remaining < 0 ? "danger" : ratio >= 0.85 ? "warning" : "good"
        return CategoryBudgetStatus(budgetId: budget.id, category: budget.category, limit: limit, carried: carried,
                                    spent: spent, remaining: remaining, ratio: ratio, tone: tone)
    }
    .sorted { $0.ratio > $1.ratio }
}

public func budgetStatus(_ state: LedgerState, category: String, monthKey: String) -> CategoryBudgetStatus? {
    monthBudgetStatuses(state, monthKey: monthKey).first { budgetKey($0.category) == budgetKey(category) }
}

// MARK: - Rule conditions

/// What a rule with conditions is tested against. `texts` are lowercased.
public struct RuleRow {
    public var texts: [String]
    public var amount: Double
    public var accountId: String?
    public var date: String?
}

extension CategoryRule {
    public var hasConditions: Bool { !(conditions ?? []).isEmpty }
}

private func ruleText(_ value: String) -> String {
    value.lowercased().split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
}

private func ruleNumber(_ value: JSONValue?) -> Double? {
    switch value {
    case .number(let number): return number
    case .string(let text): return Double(text.filter { "0123456789.-".contains($0) })
    case .array(let items): return ruleNumber(items.first)
    default: return nil
    }
}

private func rulePair(_ value: JSONValue) -> (Double, Double)? {
    guard case .array(let items) = value, items.count >= 2, let low = ruleNumber(items[0]), let high = ruleNumber(items[1]) else { return nil }
    return low <= high ? (low, high) : (high, low)
}

private func ruleList(_ value: JSONValue) -> [String] {
    switch value {
    case .array(let items): return items.compactMap { $0.stringValue ?? $0.numberValue.map { String($0) } }.map(ruleText).filter { !$0.isEmpty }
    case .string(let text): return text.split(separator: ",").map { ruleText(String($0)) }.filter { !$0.isEmpty }
    default: return []
    }
}

private func compareRuleNumber(_ op: String, _ actual: Double?, _ value: JSONValue) -> Bool {
    guard let actual else { return false }
    if op == "between" {
        guard let (low, high) = rulePair(value) else { return false }
        return actual >= low - 1e-9 && actual <= high + 1e-9
    }
    guard let target = ruleNumber(value) else { return false }
    switch op {
    case "is": return abs(actual - target) < 0.005
    case "gt": return actual > target
    case "lt": return actual < target
    case "isApprox": return abs(actual - target) <= abs(target) * 0.075 + 0.005
    default: return false
    }
}

public func conditionMatches(_ condition: RuleCondition, _ row: RuleRow) -> Bool {
    switch condition.field {
    case "name":
        let texts = row.texts.map(ruleText).filter { !$0.isEmpty }
        guard !texts.isEmpty else { return false }
        if condition.op == "matches" {
            guard let pattern = condition.value.stringValue, pattern.count <= 200,
                  let regex = try? NSRegularExpression(pattern: pattern, options: .caseInsensitive) else { return false }
            return row.texts.contains { regex.firstMatch(in: $0, range: NSRange($0.startIndex..., in: $0)) != nil }
        }
        if condition.op == "oneOf" { return ruleList(condition.value).contains { texts.contains($0) } }
        let needle = ruleText(condition.value.stringValue ?? "")
        guard !needle.isEmpty else { return false }
        switch condition.op {
        case "contains": return texts.contains { $0.contains(needle) }
        case "is": return texts.contains(needle)
        case "startsWith": return texts.contains { $0.hasPrefix(needle) }
        case "endsWith": return texts.contains { $0.hasSuffix(needle) }
        default: return false
        }
    case "amount":
        return compareRuleNumber(condition.op, abs(row.amount), condition.value)
    case "day":
        let day = row.date.flatMap { $0.count >= 10 ? Double($0.dropFirst(8).prefix(2)) : nil }
        return compareRuleNumber(condition.op, day, condition.value)
    case "account":
        guard let accountId = row.accountId else { return false }
        if condition.op == "is" { return condition.value.stringValue == accountId }
        if condition.op == "oneOf", case .array(let items) = condition.value { return items.contains { $0.stringValue == accountId } }
        return false
    default:
        return false
    }
}

public func ruleMatchesConditions(_ rule: CategoryRule, _ row: RuleRow) -> Bool {
    guard let conditions = rule.conditions, !conditions.isEmpty else { return false }
    return rule.match == "any" ? conditions.contains { conditionMatches($0, row) } : conditions.allSatisfy { conditionMatches($0, row) }
}

/// Rules with conditions, most specific first ("all" weighs double), then most recently edited.
public func findConditionRule(_ rules: [CategoryRule], _ row: RuleRow) -> CategoryRule? {
    func weight(_ rule: CategoryRule) -> Int { (rule.conditions?.count ?? 0) * (rule.match == "any" ? 1 : 2) }
    return rules.filter(\.hasConditions)
        .sorted { weight($0) != weight($1) ? weight($0) > weight($1) : $0.updatedAt > $1.updatedAt }
        .first { ruleMatchesConditions($0, row) }
}
