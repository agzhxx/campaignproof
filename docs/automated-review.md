# Automated brief review

Phase 7 adds advisory checks to every processed deliverable version. The worker evaluates the submitted caption against the campaign's structured requirements after the media asset reaches `READY`. It stores one finding per requirement with a severity, stable code, explanation, evidence excerpt, and confidence.

## Deterministic behavior

- `HASHTAG`, `MENTION`, `LINK`, `DISCOUNT_CODE`, `PHRASE`, and `DISCLOSURE` use case-insensitive text matching.
- A missing `REQUIRED` value and a present `PROHIBITED` value produce `ERROR` findings.
- Satisfied requirements produce `INFO` findings so reviewers can see what was checked.
- `OTHER` requirements produce `WARNING` findings and always require human review.
- Re-running the media job replaces only `RULE_ENGINE` findings for that version, making retries safe.

The versioned evaluation fixture is at `packages/rules/test/evaluation.cases.json`. It currently contains three scenarios and seven deterministic assertions: a compliant caption, missing/prohibited content, and a custom manual rule. The expected error-code precision and recall are both 100% for this intentionally small regression dataset. This is a software test result, not a claim about real-world semantic accuracy.

Run the evaluation with:

```bash
pnpm --filter @campaignproof/rules test
```

## Human authority

Findings are advisory. Owners and managers can accept or dismiss a finding; dismissals require a reason and every action is audited. This operation updates only the finding. It cannot update a deliverable status or create an approval.

## Optional providers and cost controls

The worker defines provider boundaries for transcription and semantic review, but no paid provider is required or called. Both are disabled by default:

```dotenv
TRANSCRIPTION_ENABLED=false
SEMANTIC_REVIEW_ENABLED=false
AUTOMATED_REVIEW_MAX_COST_MINOR=0
```

Enabling a flag without a configured adapter only emits a warning and leaves deterministic findings available. Provider work runs after the submitted asset is stored and marked ready; failures are logged without deleting the version or changing it to failed. A future adapter must enforce the configured minor-unit spending ceiling before making a paid request.
