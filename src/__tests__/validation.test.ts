import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import Anthropic from '@anthropic-ai/sdk';
import { buildCLI } from '../index';
import { BankingAPIClient } from '../clients/BankingAPIClient';

jest.mock('../clients/BankingAPIClient');
const MockClient = BankingAPIClient as jest.MockedClass<typeof BankingAPIClient>;

jest.mock('@anthropic-ai/sdk');
const RealAPIError = (jest.requireActual('@anthropic-ai/sdk') as typeof import('@anthropic-ai/sdk')).default.APIError;

describe('Validation & error handling - Issue #6', () => {
  let tmpDir: string;
  const originalExit = process.exit.bind(process);
  const originalConsoleError = console.error;
  const originalConsoleLog = console.log;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'val-test-'));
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
    jest.clearAllMocks();
  });

  describe('--framework validation', () => {
    it('rejects unsupported framework with exit code 1', async () => {
      await buildCLI().parseAsync(['node', 'test', '-f', 'vitest', '-p', './foo.ts']);
      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('unsupported framework'));
    });

    it('accepts playwright', async () => {
      const src = path.join(tmpDir, 'A.ts');
      fs.writeFileSync(src, 'const a = 1;');
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);
      expect(process.exit).not.toHaveBeenCalledWith(1);
    });

    it('accepts junit', async () => {
      const src = path.join(tmpDir, 'A.java');
      fs.writeFileSync(src, 'public class A {}');
      await buildCLI().parseAsync(['node', 'test', '-f', 'junit', '-p', src]);
      expect(process.exit).not.toHaveBeenCalledWith(1);
    });
  });

  describe('--path validation', () => {
    it('exits with code 1 when file does not exist', async () => {
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', '/no/such/file.ts']);
      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('File not found'));
    });

    it('exits with code 1 when file is empty', async () => {
      const src = path.join(tmpDir, 'empty.ts');
      fs.writeFileSync(src, '   ');
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);
      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('File is empty'));
    });
  });

  describe('--timeout validation', () => {
    it('defaults to 30000ms', async () => {
      const src = path.join(tmpDir, 'T.ts');
      fs.writeFileSync(src, 'const t = 1;');
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src]);
      expect(MockClient).toHaveBeenCalledWith(undefined, undefined, 30000);
    });

    it('accepts a custom timeout value', async () => {
      const src = path.join(tmpDir, 'T.ts');
      fs.writeFileSync(src, 'const t = 1;');
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', src, '--timeout', '5000']);
      expect(MockClient).toHaveBeenCalledWith(undefined, undefined, 5000);
    });

    it('exits with code 1 for non-numeric timeout', async () => {
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', './foo.ts', '--timeout', 'abc']);
      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('--timeout must be a positive integer'));
    });

    it('exits with code 1 for zero timeout', async () => {
      await buildCLI().parseAsync(['node', 'test', '-f', 'playwright', '-p', './foo.ts', '--timeout', '0']);
      expect(process.exit).toHaveBeenCalledWith(1);
    });
  });

  describe('Claude API error handling', () => {
    let mockStream: jest.Mock;
    let mockFinalMessage: jest.Mock;
    const MockedAnthropic = Anthropic as jest.MockedClass<typeof Anthropic>;

    beforeEach(() => {
      mockFinalMessage = jest.fn();
      mockStream = jest.fn().mockReturnValue({ finalMessage: mockFinalMessage });
      MockedAnthropic.mockImplementation(() => ({
        messages: { stream: mockStream },
      }) as never);
    });

    it('throws BankingAPIClientError wrapping a Claude APIError', async () => {
      const apiErr = new RealAPIError(503, { error: { message: 'overloaded' } } as never, 'overloaded', new Headers());
      mockStream.mockReturnValue({ finalMessage: jest.fn().mockRejectedValue(apiErr) });

      const client = new (jest.requireActual('../clients/BankingAPIClient').BankingAPIClient)('test-key');

      await expect(client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }))
        .rejects.toMatchObject({ statusCode: 503, message: expect.stringContaining('503') });
    });

    it('throws BankingAPIClientError when Claude returns no text', async () => {
      mockFinalMessage.mockResolvedValueOnce({ content: [{ type: 'thinking', thinking: 'hmm' }] });

      const client = new (jest.requireActual('../clients/BankingAPIClient').BankingAPIClient)('test-key');

      await expect(client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }))
        .rejects.toThrow('Claude returned no text content');
    });

    it('returns testCode on successful Claude response', async () => {
      mockFinalMessage.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'test("ok", () => {})' }],
      });

      const client = new (jest.requireActual('../clients/BankingAPIClient').BankingAPIClient)('test-key');
      const result = await client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' });
      expect(result.testCode).toContain('ok');
    });
  });
});
