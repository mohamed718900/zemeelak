/** Text helpers shared by retrieval and intent detection. Handles Arabic and English. */

const ARABIC_DIACRITICS = /[ً-ٰٟـ]/g;

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");
}

const STOP = new Set([
  "the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "is", "are", "do", "does", "you", "your", "i", "me", "my", "we", "it", "can", "what", "how", "with", "have", "has", "be", "this", "that", "please", "hi", "hello",
  "في", "من", "على", "الى", "الي", "عن", "هل", "ما", "ماذا", "كيف", "او", "و", "يا", "لو", "انا", "انت", "عندكم", "مع", "هذا", "هذه", "ان",
]);

export function tokens(text: string): string[] {
  return normalize(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => (t.startsWith("ال") && t.length > 4 ? t.slice(2) : t))
    .map((t) => (t.length > 4 && /^[a-z]+s$/.test(t) ? t.slice(0, -1) : t))
    .filter((t) => t.length > 1 && !STOP.has(t));
}

/** Lexical relevance score used in demo mode and as a fallback when no embeddings are configured. */
export function lexicalScore(query: string, doc: string): number {
  const q = new Set(tokens(query));
  if (q.size === 0) return 0;
  const d = tokens(doc);
  if (d.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const t of d) counts.set(t, (counts.get(t) ?? 0) + 1);
  let hit = 0;
  for (const t of q) {
    const exact = counts.get(t) ?? 0;
    if (exact) { hit += 1 + Math.log(1 + exact) * 0.3; continue; }
    // prefix match helps with plurals and Arabic suffixes
    for (const [w] of counts) {
      if (w.length >= 4 && t.length >= 4 && (w.startsWith(t) || t.startsWith(w))) { hit += 0.6; break; }
    }
  }
  return hit / q.size;
}

export function detectLanguage(text: string): "ar" | "en" {
  const arabic = (text.match(/[؀-ۿ]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return arabic > latin ? "ar" : "en";
}
