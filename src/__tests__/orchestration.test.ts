import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { buildCLI } from '../index';
import { BankingAPIClient } from '../clients/BankingAPIClient';

jest.mock('../clients/BankingAPIClient');
const MockClient = BankingAPIClient as jest.MockedClass<typeof BankingAPIClient>;

describe('CLI orchestration - Issue #5', () => {
  let tmpDir: string;
  const originalExit = process.exit.bind(process);
  const originalConsoleError = console.error;
  const originalConsoleLog = console.log;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-test-'));
    process.exit = jest.fn() as never;
    console.error = jest.fn();
    console.log = jest.fn();
    MockClient.mockClear();
  });

  afterEach(() => {
    process.exit = originalExit;
    console.error = originalConsoleError;
    console.log = originalConsoleLog;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('runs full pipeline and writes test file', async () => {
    const src = path.join(tmpDir, 'MyService.ts');
    fs.writeFileSync(src, 'export class MyService { greet() { return "hello"; } }');

    MockClient.prototype.generateTests = jest.fn().mockResolvedValue({
      testCode: 'test("greet", () => expect(new MyService().greet()).toBe("hello"));',
    });

    await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);

    const outPath = path.join(tmpDir, 'MyService.test.ts');
    expect(fs.existsSync(outPath)).toBe(true);
    expect(fs.readFileSync(outPath, 'utf-8')).toContain('greet');
    expect(process.exit).not.toHaveBeenCalledWith(1);
  });

  it('calls generateTests with correct framework and source code', async () => {
    const src = path.join(tmpDir, 'Calc.ts');
    fs.writeFileSync(src, 'export const add = (a: number, b: number) => a + b;');

    MockClient.prototype.generateTests = jest.fn().mockResolvedValue({ testCode: 'test("add", () => {})' });

    await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);

    expect(MockClient.prototype.generateTests).toHaveBeenCalledWith(
      expect.objectContaining({ framework: 'playwright', sourceCode: expect.stringContaining('add') }),
    );
  });

  it('exits with code 1 and prints error when API fails', async () => {
    const src = path.join(tmpDir, 'Foo.ts');
    fs.writeFileSync(src, 'export class Foo {}');

    MockClient.prototype.generateTests = jest.fn().mockRejectedValue(new Error('API timeout'));

    await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);

    expect(process.exit).toHaveBeenCalledWith(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('API timeout'));
  });

  it('exits with code 1 when source file does not exist', async () => {
    await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', '/nonexistent/file.ts']);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('exits with code 1 for unsupported framework', async () => {
    await buildCLI().parseAsync(['node', 'test', '-f', 'mocha', '-p', './any.ts']);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('logs the three progress steps', async () => {
    const src = path.join(tmpDir, 'Bar.ts');
    fs.writeFileSync(src, 'export class Bar {}');
    MockClient.prototype.generateTests = jest.fn().mockResolvedValue({ testCode: 'test("b", () => {})' });

    await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);

    const logs = (console.log as jest.Mock).mock.calls.map((c: string[]) => c[0]);
    expect(logs.some((l: string) => l.includes('[1/3]'))).toBe(true);
    expect(logs.some((l: string) => l.includes('[2/3]'))).toBe(true);
    expect(logs.some((l: string) => l.includes('[3/3]'))).toBe(true);
  });
});
