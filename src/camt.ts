// CAMT.053 (ISO 20022 bank-to-customer statement) import. Irish and other EU banks export it as
// XML. Field choices follow Actual Budget's importer
// (packages/loot-core/src/server/transactions/import/xmlcamt2json.ts, MIT, Copyright James Long),
// rewritten without xml2js so it runs the same in the browser and in tests.

export type CamtTransaction = {
  // Booking date, ISO "YYYY-MM-DD".
  date: string;
  // Positive for money in, negative for money out.
  amount: number;
  currency: string;
  // Who the money went to or came from, falling back to the remittance text.
  payee: string;
  // Remittance or additional entry text, when it adds something to the payee.
  memo: string;
  // The bank's own reference, when it gives one, so a re-import is recognised.
  externalId?: string;
};

export type CamtStatement = {
  transactions: CamtTransaction[];
  // Entries that were pending or information-only: not money that moved, so not imported.
  skipped: number;
  // Currencies seen, in order. More than one means the file mixes accounts or currencies.
  currencies: string[];
  iban?: string;
};

type XmlNode = { name: string; attrs: Record<string, string>; children: XmlNode[]; text: string };

export function isCamt(text: string, fileName = ""): boolean {
  const head = text.slice(0, 4000);
  if (
    /<(?:\w+:)?BkToCstmrStmt[\s>]/.test(head) ||
    /urn:iso:std:iso:20022:tech:xsd:camt\.05[234]/.test(head)
  )
    return true;
  return fileName.toLowerCase().endsWith(".xml") && /<(?:\w+:)?Ntry[\s/>]/.test(text);
}

export function parseCamt(text: string): CamtStatement {
  const root = parseXml(text);
  const statements = findAll(root, "Stmt").concat(findAll(root, "Rpt"), findAll(root, "Ntfctn"));
  const transactions: CamtTransaction[] = [];
  const currencies: string[] = [];
  let skipped = 0;
  let iban: string | undefined;

  for (const statement of statements) {
    iban ??= textAt(statement, ["Acct", "Id", "IBAN"]) || undefined;
    for (const entry of childrenNamed(statement, "Ntry")) {
      const status = (textAt(entry, ["Sts", "Cd"]) || textAt(entry, ["Sts"])).toUpperCase();
      if (status === "PDNG" || status === "INFO") {
        skipped += 1;
        continue;
      }
      const date = readDate(child(entry, "BookgDt")) || readDate(child(entry, "ValDt"));
      if (!date) continue;
      const entryAmount = readAmount(entry);
      const entryCredit = textAt(entry, ["CdtDbtInd"]).toUpperCase() !== "DBIT";
      const entryText = textAt(entry, ["AddtlNtryInf"]);
      const entryRef = textAt(entry, ["AcctSvcrRef"]) || textAt(entry, ["NtryRef"]);
      const details = findAll(entry, "TxDtls");

      // A batched booking lists each payment in its details; one detail is the entry itself.
      if (details.length > 1) {
        details.forEach((detail, index) => {
          const amount = readAmount(detail) ?? null;
          if (!amount) return;
          const credit = textAt(detail, ["CdtDbtInd"])
            ? textAt(detail, ["CdtDbtInd"]).toUpperCase() !== "DBIT"
            : entryCredit;
          const ref =
            textAt(detail, ["Refs", "AcctSvcrRef"]) || textAt(detail, ["Refs", "EndToEndId"]);
          transactions.push(
            buildTransaction({
              date,
              amount,
              credit,
              detail,
              entryText,
              externalId:
                ref && ref !== "NOTPROVIDED"
                  ? ref
                  : entryRef
                    ? `${entryRef}-${index + 1}`
                    : undefined,
            }),
          );
          noteCurrency(currencies, amount.currency);
        });
        continue;
      }

      if (!entryAmount) continue;
      const ref =
        (details[0] &&
          (textAt(details[0], ["Refs", "AcctSvcrRef"]) ||
            textAt(details[0], ["Refs", "EndToEndId"]))) ||
        entryRef;
      transactions.push(
        buildTransaction({
          date,
          amount: entryAmount,
          credit: entryCredit,
          detail: details[0],
          entryText,
          externalId: ref && ref !== "NOTPROVIDED" ? ref : undefined,
        }),
      );
      noteCurrency(currencies, entryAmount.currency);
    }
  }

  return { transactions, skipped, currencies, iban };
}

function buildTransaction({
  date,
  amount,
  credit,
  detail,
  entryText,
  externalId,
}: {
  date: string;
  amount: { value: number; currency: string };
  credit: boolean;
  detail?: XmlNode;
  entryText: string;
  externalId?: string;
}): CamtTransaction {
  // Money in names the debtor (who paid), money out the creditor (who was paid).
  const party = detail
    ? (credit ? partyName(detail, "Dbtr") : partyName(detail, "Cdtr")) ||
      partyName(detail, credit ? "Cdtr" : "Dbtr")
    : "";
  const remittance = detail
    ? findAll(detail, "Ustrd")
        .map((node) => node.text.trim())
        .filter(Boolean)
        .join(" ")
    : "";
  const additional = (detail && textAt(detail, ["AddtlTxInf"])) || entryText;
  const payee = (party || remittance || additional || (credit ? "Money in" : "Money out"))
    .replace(/\s+/g, " ")
    .trim();
  const memo = [remittance, additional]
    .filter((text) => text && text !== payee)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const signed = credit ? amount.value : -amount.value;
  return {
    date,
    amount: Number(signed.toFixed(2)),
    currency: amount.currency,
    payee,
    memo,
    externalId,
  };
}

function partyName(detail: XmlNode, role: "Cdtr" | "Dbtr"): string {
  const parties = child(detail, "RltdPties");
  if (!parties) return "";
  const party = child(parties, role);
  // camt.053.001.08+ nests the name one level deeper, under Pty.
  return (party && (textAt(party, ["Nm"]) || textAt(party, ["Pty", "Nm"]))) || "";
}

function readAmount(node: XmlNode): { value: number; currency: string } | null {
  // The entry's own Amt, or a detail's AmtDtls/TxAmt/Amt.
  const direct =
    child(node, "Amt") ??
    child(child(child(node, "AmtDtls"), "TxAmt"), "Amt") ??
    child(child(child(node, "AmtDtls"), "InstdAmt"), "Amt");
  if (!direct) return null;
  const value = Number(direct.text.trim().replace(",", "."));
  if (!Number.isFinite(value) || value === 0) return null;
  return { value: Math.abs(value), currency: (direct.attrs.Ccy ?? "").toUpperCase() };
}

function readDate(node: XmlNode | undefined): string {
  if (!node) return "";
  const raw = textAt(node, ["Dt"]) || textAt(node, ["DtTm"]) || node.text;
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
}

function noteCurrency(currencies: string[], currency: string) {
  if (currency && !currencies.includes(currency)) currencies.push(currency);
}

// ─── A small XML reader ──────────────────────────────────────────────────────
// Enough for bank statements: elements, attributes, text, comments, CDATA and the five standard
// entities plus numeric ones. Namespace prefixes are dropped from names.

function localName(name: string): string {
  const colon = name.indexOf(":");
  return colon === -1 ? name : name.slice(colon + 1);
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, code: string) => {
    const lower = code.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    const point = lower.startsWith("#x")
      ? parseInt(lower.slice(2), 16)
      : parseInt(lower.slice(1), 10);
    return Number.isFinite(point) ? String.fromCodePoint(point) : whole;
  });
}

export function parseXml(text: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [], text: "" };
  const stack: XmlNode[] = [root];
  const tag =
    /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = tag.exec(text))) {
    const top = stack[stack.length - 1];
    if (match.index > last) top.text += decodeEntities(text.slice(last, match.index));
    last = tag.lastIndex;
    if (match[1] !== undefined) {
      top.text += match[1];
      continue;
    }
    if (!match[3]) continue; // comment, declaration or doctype
    const name = localName(match[3]);
    if (match[2] === "/") {
      // Close the nearest open element with this name; tolerate stray closers.
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].name === name) {
          stack.length = index;
          break;
        }
      }
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const attr of (match[4] ?? "").matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[localName(attr[1])] = decodeEntities(attr[2] ?? attr[3] ?? "");
    }
    const node: XmlNode = { name, attrs, children: [], text: "" };
    top.children.push(node);
    if (match[5] !== "/") stack.push(node);
  }
  if (!root.children.length) throw new Error("This file isn't readable XML.");
  return root;
}

function child(node: XmlNode | undefined | null, name: string): XmlNode | undefined {
  return node?.children.find((item) => item.name === name);
}

function childrenNamed(node: XmlNode, name: string): XmlNode[] {
  return node.children.filter((item) => item.name === name);
}

function findAll(node: XmlNode, name: string, found: XmlNode[] = []): XmlNode[] {
  for (const item of node.children) {
    if (item.name === name) found.push(item);
    else findAll(item, name, found);
  }
  return found;
}

function textAt(node: XmlNode, path: string[]): string {
  let current: XmlNode | undefined = node;
  for (const name of path) current = child(current, name);
  return current ? current.text.trim() : "";
}
