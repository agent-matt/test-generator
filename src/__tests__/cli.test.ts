import { buildCLI } from '../index';

describe('CLI - Issue #1: Setup CLI architecture', () => {
  const originalExit = process.exit.bind(process);
  const originalConsoleError = console.error;

  beforeEach(() => {
    process.exit = jest.fn() as never;
    console.error = jest.fn();
  });

  afterEach(() => {
    process.exit = originalExit;
    console.error = originalConsoleError;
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

  it('exits with code 1 when an unsupported framework is provided', () => {
    const program = buildCLI();
    program.parse(['node', 'test', '-f', 'mocha', '-p', './foo.ts']);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('accepts "playwright" as a valid framework', () => {
    const program = buildCLI();
    program.parse(['node', 'test', '-f', 'playwright', '-p', './foo.ts']);
    expect(process.exit).not.toHaveBeenCalledWith(1);
  });

  it('accepts "junit" as a valid framework', () => {
    const program = buildCLI();
    program.parse(['node', 'test', '-f', 'junit', '-p', './foo.java']);
    expect(process.exit).not.toHaveBeenCalledWith(1);
  });

  it('has version 1.0.0', () => {
    const program = buildCLI();
    expect(program.version()).toBe('1.0.0');
  });
});
