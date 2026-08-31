export type RuleRequirement = {
  id: string;
  kind: 'REQUIRED' | 'PROHIBITED';
  type:
    | 'HASHTAG'
    | 'MENTION'
    | 'LINK'
    | 'DISCOUNT_CODE'
    | 'PHRASE'
    | 'DISCLOSURE'
    | 'OTHER';
  value: string;
  description?: string | null;
};

export type RuleFinding = {
  requirementId: string;
  severity: 'INFO' | 'WARNING' | 'ERROR';
  code: string;
  title: string;
  explanation: string;
  evidenceText?: string;
  confidence: number;
};

export type RuleEvaluation = {
  findings: RuleFinding[];
  summary: { checked: number; passed: number; failed: number; manual: number };
};

export function evaluateBrief(input: {
  requirements: RuleRequirement[];
  caption?: string | null;
  transcript?: string | null;
}): RuleEvaluation {
  const content = [input.caption, input.transcript].filter(Boolean).join('\n');
  let passed = 0;
  let failed = 0;
  let manual = 0;
  const findings = input.requirements.map((requirement): RuleFinding => {
    if (requirement.type === 'OTHER') {
      manual += 1;
      return {
        requirementId: requirement.id,
        severity: 'WARNING',
        code: 'MANUAL_REVIEW_REQUIRED',
        title: 'Manual review required',
        explanation:
          requirement.description?.trim() ||
          `Check the custom requirement: ${requirement.value}`,
        confidence: 1,
      };
    }

    const evidenceText = findEvidence(
      content,
      requirement.value,
      requirement.type,
    );
    const matched = Boolean(evidenceText);
    const satisfied = requirement.kind === 'REQUIRED' ? matched : !matched;
    if (satisfied) passed += 1;
    else failed += 1;
    const label = requirement.type.toLowerCase().replace('_', ' ');

    return {
      requirementId: requirement.id,
      severity: satisfied ? 'INFO' : 'ERROR',
      code: satisfied
        ? requirement.kind === 'REQUIRED'
          ? 'REQUIREMENT_SATISFIED'
          : 'PROHIBITION_SATISFIED'
        : requirement.kind === 'REQUIRED'
          ? `MISSING_${requirement.type}`
          : `PROHIBITED_${requirement.type}`,
      title: satisfied
        ? `${label} check passed`
        : requirement.kind === 'REQUIRED'
          ? `Missing required ${label}`
          : `Prohibited ${label} found`,
      explanation:
        requirement.description?.trim() ||
        `${requirement.kind === 'REQUIRED' ? 'Required' : 'Prohibited'} value: ${requirement.value}`,
      ...(evidenceText ? { evidenceText } : {}),
      confidence: 1,
    };
  });

  return {
    findings,
    summary: { checked: input.requirements.length, passed, failed, manual },
  };
}

function findEvidence(
  content: string,
  value: string,
  type: RuleRequirement['type'],
) {
  const needle = value.trim();
  if (!needle || !content) return undefined;
  const escaped = escapeRegExp(needle);
  const tokenized = type === 'HASHTAG' || type === 'MENTION';
  const pattern = tokenized
    ? new RegExp(`(^|\\s)(${escaped})(?=$|\\s|[.,!?;:])`, 'i')
    : new RegExp(escaped, 'i');
  const match = pattern.exec(content);
  if (!match) return undefined;
  const start = Math.max(0, match.index - 40);
  const end = Math.min(content.length, match.index + match[0].length + 40);
  return content.slice(start, end).trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
