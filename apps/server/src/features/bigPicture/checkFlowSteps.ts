import type { BigPictureAnswer, DataFlow } from "@reviewdesk/shared";
import type { WorkingTreeChange } from "../../git/types";

type CheckFlowStepsInput = {
  flows: BigPictureAnswer["flows"];
  branchChanges: readonly WorkingTreeChange[];
  isCodeFound: (filePath: string, code: string) => boolean;
};

const NEW_FILE_CHANGE_KINDS = new Set(["added", "untracked"]);

// Git, not Claude, says whether a step's file is part of the branch: a file the branch didn't touch is "unchanged",
// and a file it added can only hold new code.
export function checkFlowSteps({ flows, branchChanges, isCodeFound }: CheckFlowStepsInput): DataFlow[] {
  const changeKindByPath = new Map(branchChanges.map((branchChange) => [branchChange.path, branchChange.changeKind]));
  return flows.map((flow) => ({
    ...flow,
    steps: flow.steps.map((flowStep) => {
      const changeKind = changeKindByPath.get(flowStep.path);
      const status =
        changeKind === undefined ? "unchanged" : NEW_FILE_CHANGE_KINDS.has(changeKind) ? "new" : flowStep.status;
      return {
        ...flowStep,
        status,
        isCodeVerified: flowStep.code.trim() !== "" && isCodeFound(flowStep.path, flowStep.code),
      };
    }),
  }));
}
