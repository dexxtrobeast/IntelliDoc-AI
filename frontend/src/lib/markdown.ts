/**
 * remark-math treats any `$…$` pair as inline TeX. Document answers are full of
 * currency ("between **$46 million and $48 million**"), which would otherwise be
 * swallowed as a formula and corrupt the surrounding markdown. These helpers escape
 * dollar signs that are not part of something that looks like real inline math,
 * while leaving `$$…$$` math and the contents of code spans/fences untouched.
 */

/** Multi-letter names that are legitimate inside a formula. */
const MATH_FUNCTIONS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc", "sinh", "cosh", "tanh", "coth",
  "arcsin", "arccos", "arctan", "log", "ln", "lg", "exp", "lim",
  "max", "min", "sup", "inf", "det", "dim", "ker", "deg", "gcd", "lcm", "mod", "arg",
  "sgn", "erf", "abs", "floor", "ceil", "sqrt", "Pr", "Re", "Im",
]);

/** LaTeX commands whose braced argument is prose (e.g. `\text{revenue}`). */
const TEXT_WRAPPERS =
  /\\(?:text|textrm|textbf|textit|mathrm|mathbf|mathit|operatorname|mbox|hbox)\s*\{[^{}]*\}/g;

/** Decide whether the content between two single `$` really is inline TeX. */
export function looksLikeInlineMath(raw: string): boolean {
  const content = raw.trim();
  if (!content || content !== raw) return false; // TeX delimiters must hug the content
  if (content.length > 200 || content.includes("\n")) return false;

  const stripped = content.replace(TEXT_WRAPPERS, " ").replace(/\\[a-zA-Z]+/g, " ");
  const words = stripped.match(/[A-Za-z]+/g) ?? [];
  for (const word of words) {
    if (word.length <= 2) continue; // x, n, dx, mc, xy …
    if (MATH_FUNCTIONS.has(word)) continue; // \sin, max, log …
    if (/^[A-Z]{2,5}$/.test(word)) continue; // GDP, NPV, IRR …
    return false; // "million", "and", "to", …
  }

  // A bare number or a multi-letter word is a price or a label, not a formula.
  if (/^[\d\s.,]+$/.test(content)) return false;
  if (/^[A-Za-z]+$/.test(content) && content.length > 1) return false;
  return true;
}

/** Escape currency dollars so remark-math only sees genuine TeX. */
export function protectCurrencyDollars(markdown: string): string {
  let out = "";
  let i = 0;
  const n = markdown.length;

  while (i < n) {
    const ch = markdown[i];

    // Already-escaped character (e.g. \$): copy as-is.
    if (ch === "\\") {
      out += markdown.slice(i, i + 2);
      i += 2;
      continue;
    }

    // Code: fenced blocks and inline spans must never be rewritten.
    if (ch === "`" || ch === "~") {
      let run = 1;
      while (markdown[i + run] === ch) run += 1;
      const atLineStart = i === 0 || markdown[i - 1] === "\n";

      if (run >= 3 && atLineStart) {
        const firstBreak = markdown.indexOf("\n", i);
        if (firstBreak === -1) {
          out += markdown.slice(i);
          break;
        }
        const fenceRe = new RegExp(`^ {0,3}${ch}{${run},}\\s*$`);
        let j = firstBreak + 1;
        let end = n;
        while (j < n) {
          const lineEnd = markdown.indexOf("\n", j);
          const line = markdown.slice(j, lineEnd === -1 ? n : lineEnd);
          const stop = lineEnd === -1 ? n : lineEnd + 1;
          if (fenceRe.test(line)) {
            end = stop;
            break;
          }
          j = stop;
        }
        out += markdown.slice(i, end);
        i = end;
        continue;
      }

      if (ch === "`") {
        const fence = "`".repeat(run);
        const close = markdown.indexOf(fence, i + run);
        const end = close === -1 ? i + run : close + run;
        out += markdown.slice(i, end);
        i = end;
        continue;
      }
    }

    if (ch === "$") {
      // Display / double-dollar math is copied verbatim.
      if (markdown[i + 1] === "$") {
        const close = markdown.indexOf("$$", i + 2);
        const end = close === -1 ? i + 2 : close + 2;
        out += markdown.slice(i, end);
        i = end;
        continue;
      }

      // Find the next unescaped single dollar (stop at a blank line).
      let j = i + 1;
      let close = -1;
      while (j < n) {
        const c = markdown[j];
        if (c === "\\") {
          j += 2;
          continue;
        }
        if (c === "\n" && markdown[j + 1] === "\n") break;
        if (c === "$") {
          let run = 1;
          while (markdown[j + run] === "$") run += 1;
          if (run > 1) {
            j += run;
            continue;
          }
          close = j;
          break;
        }
        j += 1;
      }

      if (close !== -1 && looksLikeInlineMath(markdown.slice(i + 1, close))) {
        out += markdown.slice(i, close + 1);
        i = close + 1;
        continue;
      }

      out += "\\$";
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}
