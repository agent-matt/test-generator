import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import axios from 'axios';
import { buildCLI } from '../index';
import { BankingAPIClient } from '../clients/BankingAPIClient';

jest.mock('../clients/BankingAPIClient');
const MockClient = BankingAPIClient as jest.MockedClass<typeof BankingAPIClient>;

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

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

  describe('Group AI API error handling', () => {
    let mockPost: jest.Mock;

    beforeEach(() => {
      mockPost = jest.fn();
      mockedAxios.create.mockReturnValue({ post: mockPost } as never);
      jest.spyOn(axios, 'isAxiosError').mockImplementation(
        (err: unknown) => (err as { _isAxiosError?: boolean })._isAxiosError === true,
      );
    });

    it('throws BankingAPIClientError wrapping an API error', async () => {
      const axiosErr = Object.assign(new Error('Service Unavailable'), {
        _isAxiosError: true,
        response: { status: 503, data: { error: { message: 'overloaded' } } },
      });
      mockPost.mockRejectedValue(axiosErr);

      const client = new (jest.requireActual('../clients/BankingAPIClient').BankingAPIClient)(
        'test-key', 'https://ai4devs.group.echonet/api/v1/chat/completions',
      );

      await expect(client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }))
        .rejects.toMatchObject({ statusCode: 503, message: expect.stringContaining('503') });
    });

    it('throws BankingAPIClientError when AI returns no text', async () => {
      mockPost.mockResolvedValueOnce({ data: { choices: [{ message: { content: null } }] } });

      const client = new (jest.requireActual('../clients/BankingAPIClient').BankingAPIClient)(
        'test-key', 'https://ai4devs.group.echonet/api/v1/chat/completions',
      );

      await expect(client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' }))
        .rejects.toThrow('AI returned no text content');
    });

    it('returns testCode on successful response', async () => {
      mockPost.mockResolvedValueOnce({
        data: { choices: [{ message: { content: 'test("ok", () => {})' } }] },
      });

      const client = new (jest.requireActual('../clients/BankingAPIClient').BankingAPIClient)(
        'test-key', 'https://ai4devs.group.echonet/api/v1/chat/completions',
      );
      const result = await client.generateTests({ framework: 'playwright', filePath: 'f.ts', sourceCode: 'x' });
      expect(result.testCode).toContain('ok');
    });
  });
});
