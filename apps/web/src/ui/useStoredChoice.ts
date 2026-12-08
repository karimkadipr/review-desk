import { useState } from "react";

// A view preference kept in the browser, so it survives a reload. Values outside `choices` fall back to the default.
export function useStoredChoice<Choice extends string>(storageKey: string, choices: readonly Choice[], defaultChoice: Choice) {
  const [choice, setChoice] = useState<Choice>(() => {
    const storedChoice = window.localStorage.getItem(storageKey);
    return choices.find((candidateChoice) => candidateChoice === storedChoice) ?? defaultChoice;
  });

  function saveChoice(nextChoice: Choice) {
    setChoice(nextChoice);
    window.localStorage.setItem(storageKey, nextChoice);
  }

  return [choice, saveChoice] as const;
}
