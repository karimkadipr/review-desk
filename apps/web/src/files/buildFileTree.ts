export type FileTreeDirectory<File> = {
  kind: "directory";
  // One or more folders joined by "/": a folder whose only child is another folder is merged into it, as on GitHub.
  name: string;
  path: string;
  children: FileTreeNode<File>[];
};

export type FileTreeFile<File> = {
  kind: "file";
  name: string;
  path: string;
  file: File;
};

export type FileTreeNode<File> = FileTreeDirectory<File> | FileTreeFile<File>;

function compareNames(firstName: string, secondName: string) {
  return firstName.localeCompare(secondName, undefined, { sensitivity: "base", numeric: true });
}

function sortAndCompress<File>(directory: FileTreeDirectory<File>): FileTreeDirectory<File> {
  const children = directory.children.map((child) => (child.kind === "directory" ? sortAndCompress(child) : child));
  children.sort((firstChild, secondChild) => {
    if (firstChild.kind !== secondChild.kind) return firstChild.kind === "directory" ? -1 : 1;
    return compareNames(firstChild.name, secondChild.name);
  });
  const onlyChild = children.length === 1 ? children[0] : undefined;
  if (directory.path !== "" && onlyChild?.kind === "directory") {
    return { ...onlyChild, name: `${directory.name}/${onlyChild.name}` };
  }
  return { ...directory, children };
}

// Folders first, then files, each alphabetically; returns the root's children.
export function buildFileTree<File>(files: readonly File[], readPath: (file: File) => string): FileTreeNode<File>[] {
  const root: FileTreeDirectory<File> = { kind: "directory", name: "", path: "", children: [] };
  files.forEach((file) => {
    const filePath = readPath(file);
    const pathParts = filePath.split("/");
    let parentDirectory = root;
    pathParts.slice(0, -1).forEach((folderName) => {
      const folderPath = parentDirectory.path === "" ? folderName : `${parentDirectory.path}/${folderName}`;
      let folder = parentDirectory.children.find(
        (child): child is FileTreeDirectory<File> => child.kind === "directory" && child.path === folderPath,
      );
      if (!folder) {
        folder = { kind: "directory", name: folderName, path: folderPath, children: [] };
        parentDirectory.children.push(folder);
      }
      parentDirectory = folder;
    });
    parentDirectory.children.push({ kind: "file", name: pathParts.at(-1) ?? filePath, path: filePath, file });
  });
  return sortAndCompress(root).children;
}
