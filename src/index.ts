#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';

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

      console.log(`[test-generator] framework=${options.framework} path=${options.path} force=${options.force}`);
      console.log('Orchestration not yet wired (see issue #5).');
    });

  return program;
}

if (require.main === module) {
  buildCLI().parse(process.argv);
}
