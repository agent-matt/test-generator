#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';
import { BankingAPIClient } from './clients/BankingAPIClient';
import { PromptBuilder } from './prompts/PromptBuilder';
import { TestFileWriter } from './writers/TestFileWriter';

const SUPPORTED_FRAMEWORKS = ['playwright', 'junit'] as const;
export type Framework = typeof SUPPORTED_FRAMEWORKS[number];

export function buildCLI(): Command {
  const program = new Command();

  program
    .name('test-generator')
    .description('CLI for automated test generation using the internal banking API')
    .version('1.0.0')
    .requiredOption('-f, --framework <framework>', `test framework to use (${SUPPORTED_FRAMEWORKS.join('|')})`)
    .requiredOption('-p, --path <path>', 'path to the source file to generate tests for')
    .option('--force', 'overwrite existing test files', false)
    .action(async (options: { framework: string; path: string; force: boolean }) => {
      if (!SUPPORTED_FRAMEWORKS.includes(options.framework as Framework)) {
        console.error(`Error: unsupported framework "${options.framework}". Choose one of: ${SUPPORTED_FRAMEWORKS.join(', ')}`);
        process.exit(1);
      }

      try {
        console.log(`[1/3] Reading source file: ${options.path}`);
        const payload = new PromptBuilder().build(options.framework, options.path);

        console.log(`[2/3] Calling banking API to generate ${options.framework} tests...`);
        const { testCode } = await new BankingAPIClient().generateTests(payload);

        console.log(`[3/3] Writing test file...`);
        new TestFileWriter().write(payload.filePath, options.framework, testCode, options.force);

        console.log('Done.');
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });

  return program;
}

if (require.main === module) {
  buildCLI().parse(process.argv);
}
