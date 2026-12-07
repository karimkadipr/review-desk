import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { simpleGit } from "simple-git";

export async function createTemporaryRepository() {
  const repositoryRootPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-test-"));
  const git = simpleGit({ baseDir: repositoryRootPath });
  await git.init();
  await git.addConfig("user.name", "Reviewdesk Test");
  await git.addConfig("user.email", "test@example.invalid");
  await git.addConfig("core.autocrlf", "false");

  async function writeRepositoryFile(filePath: string, content: string | Buffer) {
    const absoluteFilePath = path.join(repositoryRootPath, filePath);
    await mkdir(path.dirname(absoluteFilePath), { recursive: true });
    await writeFile(absoluteFilePath, content);
  }

  async function commitAll(commitMessage = "commit") {
    await git.add(["-A"]);
    await git.commit(commitMessage);
  }

  async function removeRepository() {
    await rm(repositoryRootPath, { recursive: true, force: true });
  }

  return { repositoryRootPath, git, writeRepositoryFile, commitAll, removeRepository };
}
