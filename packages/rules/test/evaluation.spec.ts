import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateBrief, type RuleRequirement } from '../src';

type Case = {
  name: string;
  caption: string;
  requirements: RuleRequirement[];
  expectedErrorCodes: string[];
};

const cases = JSON.parse(
  readFileSync(join(__dirname, 'evaluation.cases.json'), 'utf8'),
) as Case[];

describe('deterministic brief evaluation dataset', () => {
  for (const testCase of cases) {
    it(testCase.name, () => {
      const result = evaluateBrief(testCase);
      expect(
        result.findings
          .filter((finding) => finding.severity === 'ERROR')
          .map((finding) => finding.code),
      ).toEqual(testCase.expectedErrorCodes);
    });
  }
});
