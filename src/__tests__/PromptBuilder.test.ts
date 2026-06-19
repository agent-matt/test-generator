import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { PromptBuilder, PromptBuilderError } from '../prompts/PromptBuilder';

describe('PromptBuilder - Issue #3', () => {
  let tmpDir: string;
  const builder = new PromptBuilder();

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('throws PromptBuilderError when file does not exist', () => {
    expect(() => builder.build('playwright', '/nonexistent/foo.ts'))
      .toThrow(PromptBuilderError);
    expect(() => builder.build('playwright', '/nonexistent/foo.ts'))
      .toThrow('File not found');
  });

  it('throws PromptBuilderError when file is empty', () => {
    const emptyFile = path.join(tmpDir, 'empty.ts');
    fs.writeFileSync(emptyFile, '   ');
    expect(() => builder.build('playwright', emptyFile))
      .toThrow(PromptBuilderError);
    expect(() => builder.build('playwright', emptyFile))
      .toThrow('File is empty');
  });

  it('returns a payload with correct framework', () => {
    const file = path.join(tmpDir, 'foo.ts');
    fs.writeFileSync(file, 'const x = 1;');
    const payload = builder.build('playwright', file);
    expect(payload.framework).toBe('playwright');
  });

  it('returns a payload with the resolved absolute filePath', () => {
    const file = path.join(tmpDir, 'foo.ts');
    fs.writeFileSync(file, 'const x = 1;');
    const payload = builder.build('junit', file);
    expect(path.isAbsolute(payload.filePath)).toBe(true);
    expect(payload.filePath).toBe(path.resolve(file));
  });

  it('returns a payload with the full source code', () => {
    const source = 'export function add(a: number, b: number) { return a + b; }';
    const file = path.join(tmpDir, 'add.ts');
    fs.writeFileSync(file, source);
    const payload = builder.build('playwright', file);
    expect(payload.sourceCode).toBe(source);
  });

  it('payload is a plain JSON-serializable object', () => {
    const file = path.join(tmpDir, 'bar.ts');
    fs.writeFileSync(file, 'const y = 2;');
    const payload = builder.build('playwright', file);
    expect(() => JSON.stringify(payload)).not.toThrow();
    const parsed = JSON.parse(JSON.stringify(payload));
    expect(parsed).toMatchObject({ framework: 'playwright', filePath: expect.any(String), sourceCode: expect.any(String) });
  });
});
