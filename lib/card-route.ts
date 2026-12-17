// A general route toward a card, by stage. It is a guide built from common
// credit habits, not any bank's rules and not a promise of approval.
import type { Stage } from "./card-catalog";

export type Have = {
  months: number | null; // since your first card was opened
  score: number | null;
  paidInFull: boolean | null;
  utilization: number | null; // 0…1
};

export type Requirement = { label: string; ok: boolean | null }; // null = we don't know yet

export const STAGES: Record<Stage, { title: string; about: string }> = {
  1: { title: "Start and build", about: "Student and starter cards with no annual fee." },
  2: { title: "No-fee everyday card", about: "Better rewards, still no annual fee." },
  3: { title: "Card with an annual fee", about: "Only worth it if your spending earns the fee back." },
  4: { title: "Premium", about: "High fee, made for heavy spending and travel." },
};

// What's worth having before moving from `stage` to the next one.
export function beforeMovingOn(stage: Stage, have: Have): Requirement[] {
  const months = { 1: 6, 2: 12, 3: 24, 4: 0 }[stage];
  const score = { 1: 670, 2: 700, 3: 740, 4: 0 }[stage];
  const at = <T,>(value: T | null, test: (v: T) => boolean) => (value === null ? null : test(value));
  return [
    { label: `${months} months of on-time payments`, ok: at(have.months, (m) => m >= months) },
    { label: `Score of ${score} or more`, ok: at(have.score, (s) => s >= score) },
    { label: "Statement paid in full", ok: have.paidInFull },
    { label: "Using under 30% of your limit", ok: at(have.utilization, (u) => u <= 0.3) },
  ];
}

// The stages from the start up to the goal card's stage.
export function routeTo(goal: Stage): Stage[] {
  return ([1, 2, 3, 4] as const).filter((s) => s <= goal);
}
