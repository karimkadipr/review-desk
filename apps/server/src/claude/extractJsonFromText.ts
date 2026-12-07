// Models sometimes wrap JSON in a ```json fence or a sentence; try the whole text, then the fence, then the outer braces.
export function extractJsonFromText(text: string): unknown {
  const trimmedText = text.trim();
  const fencedJson = trimmedText.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1];
  const firstBraceIndex = trimmedText.indexOf("{");
  const lastBraceIndex = trimmedText.lastIndexOf("}");
  const outerBracesJson =
    firstBraceIndex !== -1 && lastBraceIndex > firstBraceIndex
      ? trimmedText.slice(firstBraceIndex, lastBraceIndex + 1)
      : undefined;

  const jsonCandidates = [trimmedText, fencedJson, outerBracesJson].filter(
    (jsonCandidate): jsonCandidate is string => jsonCandidate !== undefined,
  );
  for (const jsonCandidate of jsonCandidates) {
    try {
      return JSON.parse(jsonCandidate);
    } catch {
      // Try the next candidate.
    }
  }
  throw new SyntaxError("The answer contained no parseable JSON.");
}
