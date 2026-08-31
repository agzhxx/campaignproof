import { FindingSource, Prisma, prisma } from '@campaignproof/database';
import { evaluateBrief } from '@campaignproof/rules';

export async function runDeterministicReview(versionId: string) {
  const version = await prisma.deliverableVersion.findUnique({
    where: { id: versionId },
    include: {
      deliverable: {
        include: {
          assignment: {
            include: { campaign: { include: { requirements: true } } },
          },
        },
      },
    },
  });
  if (!version) return null;

  const evaluation = evaluateBrief({
    caption: version.caption,
    requirements: version.deliverable.assignment.campaign.requirements,
  });

  await prisma.$transaction(async (transaction) => {
    await transaction.automatedFinding.deleteMany({
      where: { versionId, source: FindingSource.RULE_ENGINE },
    });
    if (evaluation.findings.length) {
      await transaction.automatedFinding.createMany({
        data: evaluation.findings.map((finding) => ({
          organisationId: version.organisationId,
          versionId,
          requirementId: finding.requirementId,
          source: FindingSource.RULE_ENGINE,
          severity: finding.severity,
          code: finding.code,
          title: finding.title,
          explanation: finding.explanation,
          evidenceText: finding.evidenceText,
          confidence: finding.confidence,
          providerMetadata: {
            engine: 'campaignproof-rules-v1',
            deterministic: true,
          } satisfies Prisma.InputJsonObject,
        })),
      });
    }
  });
  return evaluation.summary;
}
