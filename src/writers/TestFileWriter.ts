import * as fs from 'fs';
import * as path from 'path';

export class TestFileWriterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TestFileWriterError';
  }
}

const EXTENSION_MAP: Record<string, string> = {
  playwright: '.test.ts',
  junit: 'Test.java',
};

export function resolveOutputPath(sourceFilePath: string, framework: string): string {
  const ext = EXTENSION_MAP[framework];
  if (!ext) throw new TestFileWriterError(`Unknown framework: ${framework}`);

  const dir = path.dirname(sourceFilePath);
  const base = path.basename(sourceFilePath, path.extname(sourceFilePath));

  return framework === 'junit'
    ? path.join(dir, `${base}${ext}`)
    : path.join(dir, `${base}${ext}`);
}

export class TestFileWriter {
  write(sourceFilePath: string, framework: string, testCode: string, force: boolean = false): string {
    const outputPath = resolveOutputPath(sourceFilePath, framework);

    if (fs.existsSync(outputPath) && !force) {
      throw new TestFileWriterError(
        `Test file already exists: ${outputPath}. Use --force to overwrite.`,
      );
    }

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, testCode, 'utf-8');

    console.log(`✔ Test file written: ${outputPath}`);
    return outputPath;
  }
}
