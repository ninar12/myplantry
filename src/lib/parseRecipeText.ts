export interface ParsedRecipe {
  title: string
  ingredients: string[]
  instructions: string[]
}

// Section labels inside one recipe. Ingredients and steps are kept, anything else
// (notes, tips, serving ideas) is skipped.
const INGREDIENTS_LABEL = /^(ingredients?|what you('|’)ll need|you('|’)ll need|what you need|shopping list)\b/i
const STEPS_LABEL = /^(instructions?|steps?|directions|method|how to make( it)?|preparation|to make it)\b/i
const OTHER_LABEL = /^(notes?|tips?|to serve|serving( suggestions?)?|equipment|variations?|storage|nutrition)\b/i

const LIST_ITEM = /^\s*(?:[-*•+]|\d+[.)])\s+(.*)$/

function clean(text: string): string {
  return text
    .replace(/\*\*|__/g, "")
    .replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_](?=\s|$|[.,;:!?])/g, "$1$2")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

// Turns "### 2. Spanish-Style Chickpeas:" into "Spanish-Style Chickpeas".
function cleanTitle(text: string): string {
  return clean(text)
    .replace(/^(?:recipe\s*)?\d+[.)]\s*/i, "")
    .replace(/^recipe:\s*/i, "")
    .replace(/:\s*$/, "")
    .trim()
}

// A label line on its own: a markdown heading, a fully bold line, or a short plain
// line ending in a colon. Also a list item that is only a bold label, which is how
// chat replies often write "* **How to make it:**" with the steps nested under it.
function labelOf(line: string): string | null {
  const heading = line.match(/^\s*#{1,6}\s+(.+?)\s*#*\s*$/)
  if (heading) return clean(heading[1])
  const bold = line.match(/^\s*(?:[-*•+]\s+)?\*\*(.+?)\*\*\s*:?\s*$/)
  if (bold) return clean(bold[1])
  const colon = line.match(/^\s*([^-*•+\d\s][^:]{0,40}):\s*$/)
  if (colon) return clean(colon[1])
  return null
}

function kindOf(label: string): "ingredients" | "steps" | "other" | null {
  const l = label.replace(/^\d+[.)]\s*/, "").replace(/:\s*$/, "")
  if (INGREDIENTS_LABEL.test(l)) return "ingredients"
  if (STEPS_LABEL.test(l)) return "steps"
  if (OTHER_LABEL.test(l)) return "other"
  return null
}

/**
 * Reads a recipe straight out of a Kitchen AI reply (markdown) without an AI call.
 * It only succeeds when the reply clearly lays out a title, an ingredients list and a
 * steps list. Anything looser returns null so the caller can fall back to Gemini,
 * which is slower but can infer ingredients from prose.
 */
export function parseRecipeText(content: string): ParsedRecipe | null {
  const lines = content.split("\n")
  let title = ""
  // A title guessed from a plain line gives way to a real heading that comes later.
  let titleIsGuess = false
  let mode: "ingredients" | "steps" | "other" | null = null
  const ingredients: string[] = []
  const instructions: string[] = []

  for (const line of lines) {
    if (!line.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) continue

    const label = labelOf(line)
    if (label !== null) {
      const kind = kindOf(label)
      if (kind) {
        mode = kind
        continue
      }
      // A label that isn't a section name is the recipe's title, if we don't have
      // one yet. A second title means the text holds more than one recipe; stop there.
      if (!title || (titleIsGuess && !ingredients.length && !instructions.length)) {
        title = cleanTitle(label)
        titleIsGuess = false
        mode = null
        continue
      }
      if (ingredients.length || instructions.length) break
      mode = null
      continue
    }

    const item = line.match(LIST_ITEM)
    if (item) {
      // "- **Ingredients:** 2 eggs, 1 cup milk" style inline label.
      const inline = item[1].match(/^\*\*(.+?)\*\*\s*:?\s*(.*)$/)
      if (inline) {
        const kind = kindOf(clean(inline[1]))
        if (kind) {
          mode = kind
          if (inline[2].trim() && kind === "ingredients") {
            ingredients.push(...inline[2].split(/,\s*/).map(clean).filter(Boolean))
          } else if (inline[2].trim() && kind === "steps") {
            instructions.push(clean(inline[2]))
          }
          continue
        }
      }
      const text = clean(item[1])
      if (!text) continue
      if (mode === "ingredients") ingredients.push(text)
      else if (mode === "steps") instructions.push(text)
      continue
    }

    // Plain prose: the first short line before any section can serve as the title.
    if (!title && mode === null && line.trim().length <= 80 && !/[.!?]$/.test(line.trim())) {
      title = cleanTitle(line)
      titleIsGuess = true
    }
  }

  if (!title || title.length > 120 || !ingredients.length || !instructions.length) return null
  return { title, ingredients, instructions }
}
