// "Chase" + "CHASE COLLEGE CHECKING" → "Chase College Checking".
export function accountName(institution: string, name: string): string {
  const full = name.toLowerCase().startsWith(institution.toLowerCase()) ? name : `${institution} ${name}`;
  return full
    .split(/\s+/)
    .filter(Boolean)
    // Shouted or all-lowercase words only; short capitals like "HSA" stay.
    .map((w) => ((w.length > 3 && w === w.toUpperCase()) || w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ")
    .slice(0, 60);
}
