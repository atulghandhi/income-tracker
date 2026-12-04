import { expect, test } from "@playwright/test";
import { isCamt, parseCamt, parseXml } from "../src/camt";
import { createInitialState } from "../src/finance";
import { parseBankText } from "../src/importer";

// CAMT.053 statements (docs/ACTUAL_FEATURES_PLAN.md, F1).

function statement(entries: string, { ns = true, ccy = "EUR" } = {}) {
  const open = ns
    ? '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02">'
    : "<Document>";
  return `<?xml version="1.0" encoding="UTF-8"?>
${open}
  <BkToCstmrStmt>
    <GrpHdr><MsgId>1</MsgId></GrpHdr>
    <Stmt>
      <Id>S1</Id>
      <Acct><Id><IBAN>IE29AIBK93115212345678</IBAN></Id><Ccy>${ccy}</Ccy></Acct>
      ${entries}
    </Stmt>
  </BkToCstmrStmt>
</Document>`;
}

function entry({
  amount,
  sign = "DBIT",
  date = "2026-11-03",
  status = "BOOK",
  details = "",
  extra = "",
  ccy = "EUR",
}: {
  amount: string;
  sign?: "DBIT" | "CRDT";
  date?: string;
  status?: string;
  details?: string;
  extra?: string;
  ccy?: string;
}) {
  return `<Ntry>
    <Amt Ccy="${ccy}">${amount}</Amt>
    <CdtDbtInd>${sign}</CdtDbtInd>
    <Sts>${status}</Sts>
    <BookgDt><Dt>${date}</Dt></BookgDt>
    <ValDt><Dt>${date}</Dt></ValDt>
    ${extra}
    <NtryDtls>${details}</NtryDtls>
  </Ntry>`;
}

const payTesco = `<TxDtls>
  <Refs><AcctSvcrRef>REF-1</AcctSvcrRef></Refs>
  <RltdPties><Cdtr><Nm>TESCO STORES</Nm></Cdtr></RltdPties>
  <RmtInf><Ustrd>Card 1234</Ustrd></RmtInf>
</TxDtls>`;

const salary = `<TxDtls>
  <Refs><EndToEndId>PAY-NOV</EndToEndId></Refs>
  <RltdPties><Dbtr><Nm>Acme Ltd</Nm></Dbtr><Cdtr><Nm>Me</Nm></Cdtr></RltdPties>
  <RmtInf><Ustrd>Salary November</Ustrd></RmtInf>
</TxDtls>`;

test.describe("CAMT detection", () => {
  test("recognises a CAMT.053 document by content or by an .xml file with entries", () => {
    expect(isCamt(statement(entry({ amount: "1.00" })))).toBe(true);
    expect(isCamt("<Root><Ntry/></Root>", "export.xml")).toBe(true);
    expect(isCamt("Date,Amount\n2026-01-01,4", "statement.csv")).toBe(false);
    expect(isCamt("<OFX></OFX>", "file.ofx")).toBe(false);
  });
});

test.describe("CAMT parsing", () => {
  test("money out is negative and names the creditor; money in names the debtor", () => {
    const result = parseCamt(
      statement(
        entry({ amount: "42.50", details: payTesco }) +
          entry({ amount: "2500.00", sign: "CRDT", details: salary }),
      ),
    );
    expect(result.transactions).toEqual([
      {
        date: "2026-11-03",
        amount: -42.5,
        currency: "EUR",
        payee: "TESCO STORES",
        memo: "Card 1234",
        externalId: "REF-1",
      },
      {
        date: "2026-11-03",
        amount: 2500,
        currency: "EUR",
        payee: "Acme Ltd",
        memo: "Salary November",
        externalId: "PAY-NOV",
      },
    ]);
    expect(result.iban).toBe("IE29AIBK93115212345678");
  });

  test("pending and information-only entries are not money that moved", () => {
    const result = parseCamt(
      statement(
        entry({ amount: "9.99", status: "PDNG", details: payTesco }) +
          entry({ amount: "5", status: "<Cd>INFO</Cd>" }) +
          entry({ amount: "3", details: payTesco }),
      ),
    );
    expect(result.transactions).toHaveLength(1);
    expect(result.skipped).toBe(2);
  });

  test("a batched booking becomes one row per payment in it", () => {
    const batch = `<Btch><NbOfTxs>2</NbOfTxs></Btch>
      <TxDtls><Refs><AcctSvcrRef>B-1</AcctSvcrRef></Refs><AmtDtls><TxAmt><Amt Ccy="EUR">60.00</Amt></TxAmt></AmtDtls><RltdPties><Cdtr><Nm>Electric Ireland</Nm></Cdtr></RltdPties></TxDtls>
      <TxDtls><Refs><AcctSvcrRef>B-2</AcctSvcrRef></Refs><AmtDtls><TxAmt><Amt Ccy="EUR">40.00</Amt></TxAmt></AmtDtls><RltdPties><Cdtr><Nm>Irish Water</Nm></Cdtr></RltdPties></TxDtls>`;
    const result = parseCamt(statement(entry({ amount: "100.00", details: batch })));
    expect(result.transactions.map((row) => [row.payee, row.amount, row.externalId])).toEqual([
      ["Electric Ireland", -60, "B-1"],
      ["Irish Water", -40, "B-2"],
    ]);
  });

  test("works without a namespace, with date-times, and with the newer nested party name", () => {
    const details = `<TxDtls><RltdPties><Cdtr><Pty><Nm>Bord Gáis</Nm></Pty></Cdtr></RltdPties></TxDtls>`;
    const xml = statement(entry({ amount: "12.30", details }), { ns: false }).replace(
      /<BookgDt><Dt>2026-11-03<\/Dt><\/BookgDt>/,
      "<BookgDt><DtTm>2026-11-04T09:15:00</DtTm></BookgDt>",
    );
    const [row] = parseCamt(xml).transactions;
    expect(row).toMatchObject({ date: "2026-11-04", amount: -12.3, payee: "Bord Gáis" });
  });

  test("no party falls back to the remittance text, then the entry's own text", () => {
    const remitOnly = `<TxDtls><RmtInf><Ustrd>Netflix.com</Ustrd></RmtInf></TxDtls>`;
    const result = parseCamt(
      statement(
        entry({ amount: "15.99", details: remitOnly }) +
          entry({ amount: "2.00", extra: "<AddtlNtryInf>Bank fee</AddtlNtryInf>" }),
      ),
    );
    expect(result.transactions.map((row) => row.payee)).toEqual(["Netflix.com", "Bank fee"]);
  });

  test("decodes XML entities in names", () => {
    const details = `<TxDtls><RltdPties><Cdtr><Nm>M&amp;S Food &#x26; Co</Nm></Cdtr></RltdPties></TxDtls>`;
    expect(parseCamt(statement(entry({ amount: "8.00", details }))).transactions[0].payee).toBe(
      "M&S Food & Co",
    );
  });

  test("unreadable XML throws", () => {
    expect(() => parseXml("not xml at all")).toThrow();
  });
});

test.describe("CAMT through the importer", () => {
  test("rows reach the import review with the bank's reference as the duplicate key", () => {
    const state = { ...createInitialState("IE", "EUR"), selectedMonth: "2026-11" };
    const result = parseBankText({
      text: statement(
        entry({ amount: "42.50", details: payTesco }) +
          entry({ amount: "2500.00", sign: "CRDT", details: salary }),
      ),
      fileName: "aib.xml",
      state,
    });
    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(2);
    const income = result.rows.find((row) => row.amount > 0)!;
    expect(income.kind).toBe("income");
    expect(income.hash).toBe("ext-PAY-NOV");
    const spend = result.rows.find((row) => row.amount < 0)!;
    expect(spend.date).toBe("2026-11-03");
    expect(spend.description).toContain("TESCO STORES");
  });

  test("a statement in another currency says so", () => {
    const state = createInitialState("GB", "GBP");
    const result = parseBankText({
      text: statement(entry({ amount: "10", details: payTesco })),
      fileName: "camt.xml",
      state,
    });
    expect(result.rows).toHaveLength(1);
    expect(result.errors.join(" ")).toMatch(/in EUR/);
  });

  test("a statement of pending entries explains why nothing imports", () => {
    const state = createInitialState("IE", "EUR");
    const result = parseBankText({
      text: statement(entry({ amount: "10", status: "PDNG", details: payTesco })),
      fileName: "camt.xml",
      state,
    });
    expect(result.rows).toHaveLength(0);
    expect(result.errors[0]).toMatch(/pending/);
  });
});
