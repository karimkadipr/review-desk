import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";
import { HIGHLIGHT_LANGUAGE_BY_FILE_EXTENSION } from "../markdown/constants";

export function findHighlightLanguageForPath(filePath: string) {
  const fileExtension = filePath.split(".").pop()?.toLowerCase();
  const languageName = fileExtension ? HIGHLIGHT_LANGUAGE_BY_FILE_EXTENSION[fileExtension] : undefined;
  return languageName && hljs.getLanguage(languageName) ? languageName : undefined;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// One line at a time: a diff shows fragments, so a comment or string that spans lines may colour imperfectly.
// highlight.js escapes the code it returns, so the HTML holds only its own <span> tags.
export function highlightCodeLine(codeLine: string, languageName: string | undefined) {
  if (!languageName) return escapeHtml(codeLine);
  return hljs.highlight(codeLine, { language: languageName, ignoreIllegals: true }).value;
}
