import picomatch from "picomatch";
import { SECRET_PATH_PATTERNS } from "./constants";

const isMatchingSecretPathPattern = picomatch(SECRET_PATH_PATTERNS, { dot: true, nocase: true });

export function isSecretPath(filePath: string) {
  return isMatchingSecretPathPattern(filePath);
}
