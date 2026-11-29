export const CATEGORIES = [
  "Banking",
  "Investing",
  "Crypto",
  "Travel",
  "Mobility",
  "Food",
  "Shopping",
  "Software",
  "Energy",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

/** Apps with a public referral programme, used for autocomplete and to pre-fill the category. */
export const CATALOG: { name: string; category: Category }[] = [
  { name: "Revolut", category: "Banking" },
  { name: "N26", category: "Banking" },
  { name: "Wise", category: "Banking" },
  { name: "Monzo", category: "Banking" },
  { name: "Trade Republic", category: "Investing" },
  { name: "Scalable Capital", category: "Investing" },
  { name: "Robinhood", category: "Investing" },
  { name: "Coinbase", category: "Crypto" },
  { name: "Kraken", category: "Crypto" },
  { name: "Airbnb", category: "Travel" },
  { name: "Booking.com", category: "Travel" },
  { name: "Uber", category: "Mobility" },
  { name: "Bolt", category: "Mobility" },
  { name: "Lime", category: "Mobility" },
  { name: "Tier", category: "Mobility" },
  { name: "HelloFresh", category: "Food" },
  { name: "NeoTaste", category: "Food" },
  { name: "Lieferando", category: "Food" },
  { name: "Too Good To Go", category: "Food" },
  { name: "Vinted", category: "Shopping" },
  { name: "Back Market", category: "Shopping" },
  { name: "Claude", category: "Software" },
  { name: "Notion", category: "Software" },
  { name: "Dropbox", category: "Software" },
  { name: "Raycast", category: "Software" },
  { name: "Octopus Energy", category: "Energy" },
  { name: "Tesla", category: "Energy" },
];
