import { useState } from "react";

type SkillLevelEditorProps = {
  learnSkillLevel: string;
  onLearnSkillLevelSave: (learnSkillLevel: string) => void;
};

export function SkillLevelEditor({ learnSkillLevel, onLearnSkillLevelSave }: SkillLevelEditorProps) {
  const [draftSkillLevel, setDraftSkillLevel] = useState<string>();

  if (draftSkillLevel === undefined) {
    return (
      <p className="text-sm text-gray-400">
        <span className="font-medium text-gray-100">Your experience: </span>
        {learnSkillLevel === "" ? <span className="text-gray-400">not set</span> : learnSkillLevel}{" "}
        <button type="button" onClick={() => setDraftSkillLevel(learnSkillLevel)} className="text-blue-400 hover:underline">
          Edit
        </button>
      </p>
    );
  }

  return (
    <form
      className="space-y-2"
      onSubmit={(submitEvent) => {
        submitEvent.preventDefault();
        onLearnSkillLevelSave(draftSkillLevel);
        setDraftSkillLevel(undefined);
      }}
    >
      <label className="block text-sm font-medium text-gray-100" htmlFor="learn-skill-level">
        Your experience
      </label>
      <textarea
        id="learn-skill-level"
        value={draftSkillLevel}
        maxLength={1000}
        rows={2}
        onChange={(changeEvent) => setDraftSkillLevel(changeEvent.target.value)}
        placeholder="For example: experienced in TypeScript and NestJS, newer to Postgres internals"
        className="block w-full max-w-2xl rounded border border-gray-700 bg-gray-950 px-2 py-1 text-sm text-gray-100 placeholder:text-gray-500"
      />
      <p className="text-xs text-gray-400">Claude skips basics you already know. Changing this re-runs every batch on the next run.</p>
      <div className="flex gap-2">
        <button type="submit" className="h-7 rounded-md border border-white/10 bg-primary-button px-3 text-sm font-medium text-white hover:bg-primary-button-hover">
          Save
        </button>
        <button
          type="button"
          onClick={() => setDraftSkillLevel(undefined)}
          className="rounded border border-gray-700 px-3 py-1 text-sm text-gray-300 hover:bg-gray-800"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
