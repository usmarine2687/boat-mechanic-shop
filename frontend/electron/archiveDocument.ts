import * as fs from 'fs';
import * as path from 'path';

export async function archiveDocument(filePath: string, name: string, version: string): Promise<string> {
  const checkVersion = async () => {
    const stats = await fs.promises.stat(filePath);
    if (`${filePath}:${stats.size}:${stats.mtimeMs}` !== version) {
      throw new Error('The original document changed; it was not archived.');
    }
  };
  await checkVersion();
  const folder = path.join(path.dirname(filePath), 'Processed');
  await fs.promises.mkdir(folder, { recursive: true });
  const parsed = path.parse(name);
  for (let index = 0; ; index += 1) {
    const candidate = path.join(folder, `${parsed.name}${index ? ` (${index})` : ''}${parsed.ext}`);
    try {
      await fs.promises.copyFile(filePath, candidate, fs.constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue;
      throw error;
    }
    try {
      await checkVersion();
    } catch (error) {
      await fs.promises.unlink(candidate);
      throw error;
    }
    return candidate;
  }
}
