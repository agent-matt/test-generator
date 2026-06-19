import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { TestFileWriter, TestFileWriterError, resolveOutputPath } from '../writers/TestFileWriter';

describe('TestFileWriter - Issue #4', () => {
  let tmpDir: string;
  const writer = new TestFileWriter();

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tfw-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('resolveOutputPath', () => {
    it('appends .test.ts for playwright', () => {
      const out = resolveOutputPath('/src/MyService.ts', 'playwright');
      expect(out).toBe('/src/MyService.test.ts');
    });

    it('appends Test.java for junit', () => {
      const out = resolveOutputPath('/src/MyService.java', 'junit');
      expect(out).toBe('/src/MyServiceTest.java');
    });

    it('throws TestFileWriterError for unknown framework', () => {
      expect(() => resolveOutputPath('/src/Foo.ts', 'mocha')).toThrow(TestFileWriterError);
    });
  });

  describe('write', () => {
    it('writes test code to the correct output path', () => {
      const src = path.join(tmpDir, 'MyService.ts');
      fs.writeFileSync(src, 'export class MyService {}');
      const testCode = 'test("works", () => {});';

      const out = writer.write(src, 'playwright', testCode);

      expect(out).toBe(path.join(tmpDir, 'MyService.test.ts'));
      expect(fs.readFileSync(out, 'utf-8')).toBe(testCode);
    });

    it('creates intermediate directories if they do not exist', () => {
      const src = path.join(tmpDir, 'nested', 'deep', 'Foo.ts');
      fs.mkdirSync(path.dirname(src), { recursive: true });
      fs.writeFileSync(src, 'export class Foo {}');

      const out = writer.write(src, 'playwright', 'test("x", () => {})');
      expect(fs.existsSync(out)).toBe(true);
    });

    it('throws TestFileWriterError if file exists and force=false', () => {
      const src = path.join(tmpDir, 'Bar.ts');
      fs.writeFileSync(src, 'export class Bar {}');
      const existing = path.join(tmpDir, 'Bar.test.ts');
      fs.writeFileSync(existing, 'existing content');

      expect(() => writer.write(src, 'playwright', 'new content', false))
        .toThrow(TestFileWriterError);
      expect(() => writer.write(src, 'playwright', 'new content', false))
        .toThrow('--force');
    });

    it('overwrites existing file when force=true', () => {
      const src = path.join(tmpDir, 'Baz.ts');
      fs.writeFileSync(src, 'export class Baz {}');
      const existing = path.join(tmpDir, 'Baz.test.ts');
      fs.writeFileSync(existing, 'old content');

      writer.write(src, 'playwright', 'new content', true);
      expect(fs.readFileSync(existing, 'utf-8')).toBe('new content');
    });

    it('returns the absolute path of the written file', () => {
      const src = path.join(tmpDir, 'Qux.ts');
      fs.writeFileSync(src, 'export class Qux {}');

      const out = writer.write(src, 'playwright', 'test("q", () => {})');
      expect(path.isAbsolute(out)).toBe(true);
    });
  });
});
