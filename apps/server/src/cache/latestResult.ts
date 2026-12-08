import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { REVIEWDESK_FOLDER_NAME } from "./constants";
import { ensureReviewdeskFolder } from "./ensureReviewdeskFolder";
import { writeFileAtomically } from "./writeFileAtomically";

const LATEST_RESULTS_FOLDER_NAME = "latest";

// A stored run knows the branch it explained, so a file from before results were kept per branch can still be
// served on that branch.
type BranchResult = { branchComparison: { currentBranchName: string } };

function latestFolderPath(reviewdeskFolderPath: string, featureName: string) {
  return path.join(reviewdeskFolderPath, LATEST_RESULTS_FOLDER_NAME, featureName);
}

// Branch names hold slashes and other characters a file name can't; encoding keeps every name distinct.
function branchFileName(branchName: string) {
  return `${encodeURIComponent(branchName)}.json`;
}

async function readResultFile<ResultSchema extends z.ZodType>(filePath: string, resultSchema: ResultSchema) {
  const resultText = await readFile(filePath, "utf8").catch(() => undefined);
  if (resultText === undefined) return undefined;
  try {
    const parsedResult = resultSchema.safeParse(JSON.parse(resultText));
    return parsedResult.success ? (parsedResult.data as z.infer<ResultSchema>) : undefined;
  } catch {
    return undefined;
  }
}

// The last result a feature produced for a branch, whatever its inputs were: shown on page load, marked as out of
// date when the branch has moved on, so a reload never costs a new run. Another branch's result is never served:
// after a branch switch the tab starts empty.
export async function readLatestResult<ResultSchema extends z.ZodType<BranchResult>>(
  repositoryRootPath: string,
  featureName: string,
  branchName: string,
  resultSchema: ResultSchema,
): Promise<z.infer<ResultSchema> | undefined> {
  const reviewdeskFolderPath = path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME);
  const branchResult = await readResultFile(
    path.join(latestFolderPath(reviewdeskFolderPath, featureName), branchFileName(branchName)),
    resultSchema,
  );
  if (branchResult !== undefined) return branchResult;
  const legacyResult = await readResultFile(
    path.join(reviewdeskFolderPath, LATEST_RESULTS_FOLDER_NAME, `${featureName}.json`),
    resultSchema,
  );
  return legacyResult?.branchComparison.currentBranchName === branchName ? legacyResult : undefined;
}

export async function writeLatestResult<Result extends BranchResult>(repositoryRootPath: string, featureName: string, latestResult: Result) {
  const reviewdeskFolderPath = await ensureReviewdeskFolder(repositoryRootPath);
  const featureFolderPath = latestFolderPath(reviewdeskFolderPath, featureName);
  await mkdir(featureFolderPath, { recursive: true });
  await writeFileAtomically(
    path.join(featureFolderPath, branchFileName(latestResult.branchComparison.currentBranchName)),
    JSON.stringify(latestResult),
  );
}
