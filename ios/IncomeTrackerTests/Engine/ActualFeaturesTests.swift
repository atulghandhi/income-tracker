import XCTest
@testable import IncomeTracker

// The iOS side of the features from Actual Budget (docs/ACTUAL_FEATURES_PLAN.md): splits and tags,
// budgets and rule conditions, held to the same answers as the web's tests.
final class ActualFeaturesTests: XCTestCase {
    private func ledger(_ text: String) throws -> LedgerState {
        try JSONDecoder().decode(LedgerState.self, from: Data(text.utf8))
    }

    private let base = #""schemaVersion":11,"currency":"GBP","selectedMonth":"2026-11","goals":[],"accounts":[],"importBatches":[],"privacyMode":false,"lastSavedAt":"2026-11-01T00:00:00Z""#

    func testSplitPartsCountWhereTheyBelong() throws {
        let state = try ledger("""
        {\(base),"months":{"2026-11":{"note":"","incomes":[],"expenses":[
          {"id":"a","name":"Amazon","category":"Shopping","amount":50,"color":"#000","recurring":false,
           "splits":[{"id":"p1","category":"Shopping","amount":30},{"id":"p2","category":"Food","amount":20}]},
          {"id":"t","name":"Tesco #holiday","category":"Food","amount":40,"color":"#000","recurring":false,"tags":["Trip","#trip"]},
          {"id":"bad","name":"Old split","category":"Home","amount":60,"color":"#000","recurring":false,
           "splits":[{"id":"p1","category":"Home","amount":30},{"id":"p2","category":"Food","amount":20}]}]}}}
        """)
        let expenses = state.months["2026-11"]!.expenses
        XCTAssertEqual(categoryTotals(expenses), ["Shopping": 30, "Food": 60, "Home": 60])
        XCTAssertNil(expenses[2].splits, "a split that no longer adds up is dropped on load, as on the web")
        XCTAssertEqual(expenses[1].tags, ["trip"])
        XCTAssertEqual(entryTags(name: expenses[1].name, tags: expenses[1].tags), ["trip", "holiday"])
    }

    func testBudgetsUseOverridesCarryOverAndParts() throws {
        let state = try ledger("""
        {\(base),"months":{
          "2026-10":{"note":"","incomes":[],"expenses":[{"id":"o","name":"Tesco","category":"Food","amount":250,"color":"#000","recurring":false}]},
          "2026-11":{"note":"","incomes":[],"expenses":[
            {"id":"a","name":"Amazon","category":"Shopping","amount":50,"color":"#000","recurring":false,
             "splits":[{"id":"p1","category":"Shopping","amount":30},{"id":"p2","category":"Food","amount":20}]},
            {"id":"t","name":"Tesco","category":"Food","amount":300,"color":"#000","recurring":false}]}},
         "categoryBudgets":[{"id":"b1","category":"food","amount":300,"startMonth":"2026-10","rollover":true,
           "overrides":{"2026-11":320},"createdAt":"x","updatedAt":"x"}]}
        """)
        let status = budgetStatus(state, category: "Food", monthKey: "2026-11")!
        XCTAssertEqual(status.limit, 320)
        XCTAssertEqual(status.carried, 50)
        XCTAssertEqual(status.spent, 320)
        XCTAssertEqual(status.remaining, 50)
        XCTAssertEqual(status.tone, "warning")
        XCTAssertNil(budgetStatus(state, category: "Food", monthKey: "2026-09"), "no budget before it starts")
    }

    func testRulesWithConditionsComeFirstAndSurviveLearning() throws {
        let state = try ledger("""
        {\(base),"months":{},"categoryRules":[
          {"id":"plain","pattern":"amazon","category":"Shopping","kind":"expense","createdAt":"x","updatedAt":"x"},
          {"id":"big","pattern":"amazon","category":"Household","kind":"expense","createdAt":"x","updatedAt":"x",
           "conditions":[{"field":"name","op":"contains","value":"amazon"},{"field":"amount","op":"gt","value":500}]},
          {"id":"tfl","pattern":"","category":"Travel","kind":"expense","createdAt":"x","updatedAt":"x",
           "conditions":[{"field":"name","op":"matches","value":"^tfl|oyster"}]}]}
        """)
        XCTAssertEqual(state.categoryRules.map(\.id), ["plain", "big", "tfl"], "a rule with conditions and no pattern is kept")
        XCTAssertEqual(suggestCategory(description: "AMAZON MKTP", amount: -650, rules: state.categoryRules, bankCategory: "").category, "Household")
        XCTAssertEqual(suggestCategory(description: "AMAZON MKTP", amount: -20, rules: state.categoryRules, bankCategory: "").category, "Shopping")
        XCTAssertEqual(suggestCategory(description: "TFL TRAVEL CH", amount: -7, rules: state.categoryRules, bankCategory: "").category, "Travel")

        var learned = state
        learnCategoryRule(in: &learned, description: "AMAZON MKTP", category: "Gifts", kind: .expense)
        let big = learned.categoryRules.first { $0.id == "big" }
        XCTAssertEqual(big?.category, "Household", "learning never rewrites a rule with conditions")
        XCTAssertEqual(big?.conditions?.count, 2)
    }

    func testOperatorsMatchTheWeb() {
        let row = RuleRow(texts: ["card payment to tesco stores 3297"], amount: -107.5, accountId: "amex", date: "2026-11-28")
        XCTAssertTrue(conditionMatches(RuleCondition(field: "name", op: "startsWith", value: .string("card payment")), row))
        XCTAssertTrue(conditionMatches(RuleCondition(field: "amount", op: "isApprox", value: .number(100)), row))
        XCTAssertFalse(conditionMatches(RuleCondition(field: "amount", op: "lt", value: .number(100)), row))
        XCTAssertTrue(conditionMatches(RuleCondition(field: "amount", op: "between", value: .array([.number(110), .number(100)])), row))
        XCTAssertTrue(conditionMatches(RuleCondition(field: "day", op: "gt", value: .number(25)), row))
        XCTAssertTrue(conditionMatches(RuleCondition(field: "account", op: "oneOf", value: .array([.string("visa"), .string("amex")])), row))
        XCTAssertFalse(conditionMatches(RuleCondition(field: "name", op: "matches", value: .string("(tesco")), row))
    }

    func testNewFieldsRoundTrip() throws {
        let text = """
        {\(base),"months":{"2026-11":{"note":"","incomes":[{"id":"i","source":"Refund","amount":5,"color":"#000","recurring":false,"tags":["holiday"]}],
          "expenses":[{"id":"a","name":"Amazon","category":"Shopping","amount":50,"color":"#000","recurring":false,
           "splits":[{"id":"p1","category":"Shopping","amount":30},{"id":"p2","category":"Food","amount":20}],"tags":["gift"]}]}},
         "categoryRules":[{"id":"r","pattern":"","category":"Travel","kind":"expense","createdAt":"x","updatedAt":"x","match":"any",
           "conditions":[{"field":"amount","op":"between","value":[1,5]},{"field":"name","op":"oneOf","value":["tfl","oyster"]}]}],
         "categoryBudgets":[{"id":"b1","category":"Food","amount":300,"startMonth":"2026-10","createdAt":"x","updatedAt":"x"}]}
        """
        let state = try ledger(text)
        let again = try JSONDecoder().decode(LedgerState.self, from: JSONEncoder().encode(state))
        XCTAssertEqual(again, state)
        XCTAssertEqual(again.categoryRules.first?.match, "any")
        XCTAssertEqual(again.categoryRules.first?.conditions?.first?.value, .array([.number(1), .number(5)]))
        XCTAssertEqual(again.categoryBudgets?.first?.amount, 300)
        XCTAssertEqual(again.months["2026-11"]?.incomes.first?.tags, ["holiday"])
        // A ledger with no budgets writes none.
        let empty = try ledger("{\(base),\"months\":{}}")
        let encoded = String(data: try JSONEncoder().encode(empty), encoding: .utf8)!
        XCTAssertFalse(encoded.contains("categoryBudgets"))
    }
}
