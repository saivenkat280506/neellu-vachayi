/** The file name of a recorded line: a stable hash of who says what. */
export function clipKey(text: string, who: string): string {
  const source = `${who.trim().toLowerCase()}|${text.trim()}`;
  let h = 2166136261;
  for (let i = 0; i < source.length; i++) h = Math.imul(h ^ source.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
