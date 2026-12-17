"use client";

import { useState } from "react";

// Known places → their website, so the logo can be shown. Anything not listed
// (or whose logo fails to load) gets a colored circle with its first letter.
const DOMAINS: [RegExp, string][] = [
  [/target/i, "target.com"],
  [/dunkin/i, "dunkindonuts.com"],
  [/uber ?eats/i, "ubereats.com"],
  [/\buber\b/i, "uber.com"],
  [/mcdonald/i, "mcdonalds.com"],
  [/apple/i, "apple.com"],
  [/amazon|amzn/i, "amazon.com"],
  [/netflix/i, "netflix.com"],
  [/spotify/i, "spotify.com"],
  [/t-?mobile/i, "t-mobile.com"],
  [/verizon/i, "verizon.com"],
  [/xbox|microsoft/i, "xbox.com"],
  [/starbucks/i, "starbucks.com"],
  [/chipotle/i, "chipotle.com"],
  [/doordash/i, "doordash.com"],
  [/walmart/i, "walmart.com"],
  [/zelle/i, "zellepay.com"],
  [/venmo/i, "venmo.com"],
  [/laundrycat/i, "laundrycat.com"],
  [/chase/i, "chase.com"],
  [/mta|omny|metrocard/i, "mta.info"],
  [/google/i, "google.com"],
  [/hulu/i, "hulu.com"],
  [/disney/i, "disneyplus.com"],
  [/youtube/i, "youtube.com"],
  [/cvs/i, "cvs.com"],
  [/walgreens/i, "walgreens.com"],
  [/shein/i, "shein.com"],
  [/nike/i, "nike.com"],
];

const COLORS = ["bg-orange-200", "bg-emerald-200", "bg-sky-200", "bg-rose-200", "bg-violet-200", "bg-amber-200"];

export function MerchantIcon({ name, size = 36 }: { name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const domain = DOMAINS.find(([re]) => re.test(name))?.[1];
  const letter = (name.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
  const color = COLORS[[...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COLORS.length];
  const box = { width: size, height: size };

  if (domain && !failed) {
    return (
      // A tiny logo from Google's favicon service: it only receives the website, never amounts or dates.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
        alt=""
        style={box}
        className="shrink-0 rounded-xl bg-white object-contain p-1 shadow-sm"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span style={box} className={`flex shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-stone-700 ${color}`} aria-hidden>
      {letter}
    </span>
  );
}
