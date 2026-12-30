// Sample bank files to try the import with. Dated around today.
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const us = (date: string) => `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}`;

// [days ago, description, amount]
const CARD: [number, string, number][] = [
  [1, "STARBUCKS STORE 08812", -6.45],
  [2, "DUANE READE #14388", -12.79],
  [3, "NETFLIX.COM", -7.99],
  [4, "HALAL GUYS 53RD ST", -11],
  [6, "MTA*NYCT PAYGO", -2.9],
  [9, "UNIQLO 34TH ST", -29.9],
];
const CHECKING: [number, string, number][] = [
  [2, "ATM WITHDRAWAL 004512 965 BROADWAY NEW YORK NY", -40],
  [5, "VENMO PAYMENT", -25],
  [8, "KEY FOOD 1123 BROOKLYN NY", -18.35],
];

export function sampleCsv(kind: "card" | "checking", today: string) {
  const header = kind === "card" ? "Transaction Date,Post Date,Description,Category,Type,Amount,Memo" : "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #";
  const rows = (kind === "card" ? CARD : CHECKING).map(([ago, text, amount]) => {
    const date = us(addDays(today, -ago));
    return kind === "card" ? `${date},${date},${text},,Sale,${amount},` : `DEBIT,${date},${text},${amount},ACH_DEBIT,,`;
  });
  return `${[header, ...rows].join("\n")}\n`;
}
