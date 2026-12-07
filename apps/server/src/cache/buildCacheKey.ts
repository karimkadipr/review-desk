import { hashContent } from "../git/hashContent";

type BuildCacheKeyInput = {
  featureName: string;
  promptVersion: string;
  inputHash: string;
  // Different models give different answers, so switching models must not reuse another model's entry.
  modelName?: string;
};

export function buildCacheKey({ featureName, promptVersion, inputHash, modelName }: BuildCacheKeyInput) {
  // The default model adds nothing to the key, so entries written before --model existed still hit.
  const modelKeyPart = modelName === undefined ? "" : `\0model:${modelName}`;
  return `${featureName}-${hashContent(`${featureName}\0${promptVersion}\0${inputHash}${modelKeyPart}`)}`;
}
