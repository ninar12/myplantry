import { looksLikeRecipe } from "@/lib/looksLikeRecipe"

export interface ReplySection {
  text: string
  isRecipe: boolean
}

// Headings inside a single recipe ("Ingredients", "How to make it", ...) must not be
// treated as the start of a new recipe.
const SUBHEADING =
  /^(?:\d+[.)]\s*)?(ingredients?|instructions?|steps?|directions|method|how to make( it)?|notes?|tips?|to serve|serving|equipment|you('|’)ll need|what you('|’)ll need)\b/i

// A line that can start a recipe: a markdown heading ("## 2. Braised Chickpeas") or a
// line that is entirely a bold numbered title ("**2. Braised Chickpeas**").
function sectionTitle(line: string): { level: number; title: string } | null {
  const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
  if (heading) return { level: heading[1].length, title: heading[2].replace(/\*\*/g, "").trim() }
  const boldNumbered = line.match(/^\s*\*\*\s*(\d+[.)]\s+.+?)\s*\*\*\s*:?\s*$/)
  if (boldNumbered) return { level: 7, title: boldNumbered[1].trim() }
  return null
}

/**
 * Splits a Kitchen AI reply into sections so that a reply suggesting several recipes
 * gets one "Save recipe" per recipe instead of one button that merges them all.
 *
 * It splits at the shallowest kind of title line that appears (ignoring "Ingredients"
 * style sub-headings), then marks each piece that reads like a recipe. When fewer than
 * two pieces are recipes, the reply is returned whole so a single recipe keeps its
 * intro text and is saved exactly as before.
 */
export function splitRecipeSections(content: string): ReplySection[] {
  const whole = [{ text: content, isRecipe: looksLikeRecipe(content) }]
  const lines = content.split("\n")

  let inFence = false
  const titles: { line: number; level: number }[] = []
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) inFence = !inFence
    if (inFence) return
    const t = sectionTitle(line)
    if (t && !SUBHEADING.test(t.title)) titles.push({ line: i, level: t.level })
  })
  if (titles.length < 2) return whole

  const level = Math.min(...titles.map((t) => t.level))
  const starts = titles.filter((t) => t.level === level).map((t) => t.line)
  if (starts.length < 2) return whole

  const bounds = [0, ...starts.filter((s) => s > 0), lines.length]
  const sections: ReplySection[] = []
  for (let i = 0; i < bounds.length - 1; i++) {
    // Drop a trailing horizontal rule; it only separated this section from the next.
    const text = lines
      .slice(bounds[i], bounds[i + 1])
      .join("\n")
      .replace(/\n\s*(?:-{3,}|\*{3,}|_{3,})\s*$/, "")
      .trim()
    if (text) sections.push({ text, isRecipe: looksLikeRecipe(text) })
  }

  return sections.filter((s) => s.isRecipe).length >= 2 ? sections : whole
}
