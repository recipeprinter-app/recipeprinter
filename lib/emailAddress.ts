/** Looks like an address mail can reach. Our own check, so a form says so in
    its own words: the browser's bubble is never used (forms are noValidate). */
export function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
