// Hand-picked ways for a student to pay less. No invented numbers: prices
// move, so each tip points to the official page and says "check the price".
// Ranges below come from consumer-site roundups read in Dec 2026, not from
// the companies. Update `checkedOn` when you re-read the pages.

export const CHECKED_ON = "2026-12-02";

// Names of phone and internet providers, to spot your own bill in your charges.
export const PHONE_NET = /t-?mobile|verizon|at&t|\batt\b|mint|visible|us mobile|tello|cricket|metro|boost|xfinity|comcast|spectrum|optimum|fios|cox|frontier|google fi/i;

export const PHONE_ALTERNATIVES = [
  { name: "Mint Mobile", note: "Prepaid on T-Mobile's network; cheaper if you pay for a year up front.", url: "https://www.mintmobile.com/" },
  { name: "US Mobile", note: "Build your own plan; 20-25% student discount on some plans with a .edu email.", url: "https://www.usmobile.com/" },
  { name: "Tello", note: "Very low-cost prepaid, pay only for the data you need.", url: "https://tello.com/" },
  { name: "Visible", note: "Unlimited on Verizon's network, simple flat price.", url: "https://www.visible.com/" },
];

export const PHONE_TIPS = [
  "Most savings come from leaving a big-carrier plan for a prepaid one on the same network. You keep your number and the signal.",
  "If you stay: ask your carrier for the student or verified-student discount. It usually needs a .edu email.",
  "Sharing a family plan is often the cheapest while you study. Ask what your share would be.",
  "Pick the data you actually use. Check your last 3 months of usage before choosing unlimited.",
];

export const INTERNET_TIPS = [
  "Call and ask for the current new-customer price. Providers often give it to existing customers who say they might leave.",
  "Check your speed need: one or two people streaming and studying rarely need more than 300 Mbps.",
  "Buying your own modem and router stops the monthly rental fee.",
  "Ask if a student, low-income or bundle discount exists for your address.",
];

export const STUDENT_TIPS = [
  { title: "Amazon Prime for students", detail: "Free trial, then about half the regular price, with a .edu email.", url: "https://www.amazon.com/joinstudent" },
  { title: "Apple Music student plan", detail: "Roughly half price for as long as you're enrolled (limited years).", url: "https://www.apple.com/apple-music/" },
  { title: "Spotify Premium Student", detail: "Student price, verified every year.", url: "https://www.spotify.com/us/student/" },
  { title: "Software with your school email", detail: "Microsoft, Adobe, GitHub and many others discount or give free student access.", url: "https://education.github.com/pack" },
  { title: "Textbooks", detail: "Check your library, rent, or buy used before buying new.", url: "https://www.chegg.com/" },
  { title: "Campus perks", detail: "Many schools include free transit, gym, software and mental health. Check your student portal.", url: "" },
];
