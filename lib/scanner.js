import micromatch from "micromatch";
import fs from "node:fs";
import path from "node:path";

const SCANNED_EXTENSIONS = new Set(["md", "markdown", "epub", "pdf", "txt", "srt"]);

/**
 * Scan directory for markdown, epub, pdf, txt and srt files synchronously
 * @param {string} dirPath - Directory path to scan
 * @param {object} options - Scanner options
 * @param {string[]} options.exclude - Glob patterns to exclude; one without a slash matches that name at any depth
 * @param {boolean} options.recursive - Whether to scan recursively
 * @returns {string[]} Array of absolute file paths
 */
export function scanDirectorySync(dirPath, { exclude = ["node_modules", ".git"], recursive = true } = {}) {
  const absolutePath = path.resolve(dirPath);

  // Check if path exists
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Path does not exist: ${dirPath}`);
  }

  // Check if it's a directory
  const stats = fs.statSync(absolutePath);
  if (!stats.isDirectory()) {
    throw new Error(`Path is not a directory: ${dirPath}`);
  }

  const isExcluded = (file) => exclude.some(pattern => path.isAbsolute(pattern)
    ? micromatch.isMatch(file, pattern)
    : micromatch.isMatch(path.relative(absolutePath, file), pattern, { basename: true }));

  const files = [];
  const visited = new Set();

  const walk = (directory) => {
    const realDirectory = fs.realpathSync(directory);
    if (visited.has(realDirectory)) return;
    visited.add(realDirectory);

    for (const name of fs.readdirSync(directory)) {
      if (name.startsWith(".")) continue;

      const file = path.join(directory, name);
      if (isExcluded(file)) continue;

      // Follows symlinks; a broken link has no target to index
      const entry = fs.statSync(file, { throwIfNoEntry: false });
      if (!entry) continue;

      if (entry.isDirectory()) {
        if (recursive) walk(file);
      } else if (SCANNED_EXTENSIONS.has(getFileExtension(file))) {
        files.push(file);
      }
    }
  };

  walk(absolutePath);
  return files;
}

/**
 * Check if a path is a file or directory
 * @param {string} targetPath - Path to check
 * @returns {{ isFile: boolean, isDirectory: boolean, exists: boolean }}
 */
export function getPathType(targetPath) {
  try {
    const absolutePath = path.resolve(targetPath);
    if (!fs.existsSync(absolutePath)) {
      return { isFile: false, isDirectory: false, exists: false };
    }
    const stats = fs.statSync(absolutePath);
    return {
      isFile: stats.isFile(),
      isDirectory: stats.isDirectory(),
      exists: true,
    };
  } catch (error) {
    return { isFile: false, isDirectory: false, exists: false };
  }
}

/**
 * Get file extension
 * @param {string} filePath - File path
 * @returns {string} Extension without dot (e.g., 'md', 'epub')
 */
export function getFileExtension(filePath) {
  return path.extname(filePath).slice(1).toLowerCase();
}
