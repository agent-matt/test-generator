import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { buildCLI } from '../index';
import { BankingAPIClient } from '../clients/BankingAPIClient';

jest.mock('../clients/BankingAPIClient');
const MockClient = BankingAPIClient as jest.MockedClass<typeof BankingAPIClient>;

describe('CLI - Issue #1: Setup CLI architecture', () => {
  let tmpDir: string;
  const originalExit = process.exit.bind(process);
  const originalConsoleError = console.error;
  const originalConsoleLog = console.log;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-test-'));
    process.exit = jest.fn() as never;
    console.error = jest.fn();
    console.log = jest.fn();
    MockClient.mockClear();
    MockClient.prototype.generateTests = jest.fn().mockResolvedValue({ testCode: 'test("x", () => {})' });
  });

  afterEach(() => {
    process.exit = originalExit;
    console.error = originalConsoleError;
    console.log = originalConsoleLog;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('exposes --framework and --path as required options', () => {
    const program = buildCLI();
    const frameworkOpt = program.options.find(o => o.long === '--framework');
    const pathOpt = program.options.find(o => o.long === '--path');
    expect(frameworkOpt).toBeDefined();
    expect(pathOpt).toBeDefined();
    expect(frameworkOpt?.mandatory).toBe(true);
    expect(pathOpt?.mandatory).toBe(true);
  });

  it('exposes --force as an optional flag defaulting to false', () => {
    const program = buildCLI();
    const forceOpt = program.options.find(o => o.long === '--force');
    expect(forceOpt).toBeDefined();
    expect(forceOpt?.mandatory).toBe(false);
  });

  it('exits with code 1 when an unsupported framework is provided', async () => {
    await buildCLI().parseAsync(['node', 'test', '-f', 'mocha', '-p', './foo.ts']);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('accepts "playwright" as a valid framework', async () => {
    const src = path.join(tmpDir, 'foo.ts');
    fs.writeFileSync(src, 'export const x = 1;');
    await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);
    expect(process.exit).not.toHaveBeenCalledWith(1);
  });

  it('accepts "junit" as a valid framework', async () => {
    const src = path.join(tmpDir, 'foo.java');
    fs.writeFileSync(src, 'public class Foo {}');
    await buildCLI().parseAsync(['node', 'test', '-f', 'junit', '-p', src]);
    expect(process.exit).not.toHaveBeenCalledWith(1);
  });

  it('has version 1.0.0', () => {
    const program = buildCLI();
    expect(program.version()).toBe('1.0.0');
  });
});
