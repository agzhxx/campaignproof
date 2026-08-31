import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DeliverableStatus, FindingSeverity } from '@campaignproof/database';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter';
import { requestIdMiddleware } from '../src/common/http/request-id.middleware';
import { DatabaseService } from '../src/database/database.service';

describe('agency and brand review workflow', () => {
  let app: INestApplication;
  let database: DatabaseService;
  let organisationId = '';
  let managerUserId = '';
  let outsiderUserId = '';
  const nonce = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.use(requestIdMiddleware);
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    database = app.get(DatabaseService);
  });

  afterAll(async () => {
    if (organisationId) {
      await database.automatedFinding.deleteMany({ where: { organisationId } });
      await database.reviewApproval.deleteMany({ where: { organisationId } });
      await database.brandReviewLink.deleteMany({ where: { organisationId } });
      await database.reviewComment.deleteMany({ where: { organisationId } });
      await database.fileAsset.deleteMany({ where: { organisationId } });
      await database.deliverableVersion.deleteMany({
        where: { organisationId },
      });
      await database.creatorInvitation.deleteMany({
        where: { organisationId },
      });
      await database.deliverable.deleteMany({ where: { organisationId } });
      await database.assignment.deleteMany({ where: { organisationId } });
      await database.campaignRequirement.deleteMany({
        where: { campaign: { organisationId } },
      });
      await database.campaign.deleteMany({ where: { organisationId } });
      await database.creator.deleteMany({ where: { organisationId } });
      await database.brand.deleteMany({ where: { organisationId } });
      await database.outboxEvent.deleteMany({ where: { organisationId } });
      await database.auditEvent.deleteMany({ where: { organisationId } });
      await database.membership.deleteMany({ where: { organisationId } });
      await database.organisation.delete({ where: { id: organisationId } });
    }
    const ids = [managerUserId, outsiderUserId].filter(Boolean);
    await database.session.deleteMany({ where: { userId: { in: ids } } });
    await database.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('preserves revisions and enforces ordered review on only the newest version', async () => {
    const manager = request.agent(app.getHttpServer());
    const outsider = request.agent(app.getHttpServer());
    const registration = await manager.post('/api/auth/register').send({
      email: `review-manager-${nonce}@example.test`,
      displayName: 'Review Manager',
      password: 'review manager secure passphrase',
    });
    managerUserId = registration.body.user.id as string;
    const organisation = await manager.post('/api/organisations').send({
      name: `Review Org ${nonce}`,
      timezone: 'Asia/Almaty',
    });
    organisationId = organisation.body.organisation.id as string;
    const brand = await manager
      .post(`/api/organisations/${organisationId}/brands`)
      .send({ name: 'Approval Brand' });
    const creator = await manager
      .post(`/api/organisations/${organisationId}/creators`)
      .send({ displayName: 'Review Creator' });
    const campaign = await manager
      .post(`/api/organisations/${organisationId}/campaigns`)
      .send({
        brandId: brand.body.brand.id,
        name: 'Approval Campaign',
        currency: 'KZT',
        brandReviewNeeded: true,
        requirements: [],
      });
    const assignment = await manager
      .post(`/api/campaigns/${campaign.body.campaign.id}/assignments`)
      .send({
        creatorId: creator.body.creator.id,
        feeMinor: '0',
        currency: 'KZT',
        deliverables: [{ title: 'Review video', format: 'VIDEO' }],
      });
    const deliverableId = assignment.body.assignment.deliverables[0]
      .id as string;
    const versionOne = await database.deliverableVersion.create({
      data: {
        organisationId,
        deliverableId,
        versionNumber: 1,
        submittedById: managerUserId,
        caption: 'First attempt',
      },
    });
    await database.deliverable.update({
      where: { id: deliverableId },
      data: { status: DeliverableStatus.DRAFT_SUBMITTED },
    });

    const prematureBrand = await manager
      .post(`/api/versions/${versionOne.id}/brand-review-links`)
      .send({});
    expect(prematureBrand.status).toBe(409);
    expect(prematureBrand.body.error.code).toBe('AGENCY_APPROVAL_REQUIRED');

    const comment = await manager
      .post(`/api/versions/${versionOne.id}/comments`)
      .send({ body: 'Tighten the opening shot.', timestampMs: 2400 });
    expect(comment.status).toBe(201);

    const revision = await manager
      .post(`/api/versions/${versionOne.id}/agency-approval`)
      .send({ decision: 'REVISION_REQUESTED', reason: 'Opening is too slow.' });
    expect(revision.status).toBe(201);
    expect(revision.body.approval.stage).toBe('AGENCY');

    const versionTwo = await database.$transaction(async (transaction) => {
      const version = await transaction.deliverableVersion.create({
        data: {
          organisationId,
          deliverableId,
          versionNumber: 2,
          submittedById: managerUserId,
          caption: 'Revised attempt',
        },
      });
      await transaction.deliverable.update({
        where: { id: deliverableId },
        data: { status: DeliverableStatus.DRAFT_SUBMITTED },
      });
      return version;
    });

    const stale = await manager
      .post(`/api/versions/${versionOne.id}/agency-approval`)
      .send({ decision: 'APPROVED' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('STALE_DELIVERABLE_VERSION');

    const outsiderRegistration = await outsider
      .post('/api/auth/register')
      .send({
        email: `review-outsider-${nonce}@example.test`,
        displayName: 'Review Outsider',
        password: 'review outsider secure passphrase',
      });
    outsiderUserId = outsiderRegistration.body.user.id as string;
    expect((await outsider.get(`/api/versions/${versionTwo.id}`)).status).toBe(
      403,
    );

    const finding = await database.automatedFinding.create({
      data: {
        organisationId,
        versionId: versionTwo.id,
        severity: FindingSeverity.ERROR,
        code: 'MISSING_DISCLOSURE',
        title: 'Missing required disclosure',
        explanation: 'The required paid partnership disclosure was not found.',
        confidence: 1,
      },
    });
    const statusBeforeFindingReview = (
      await database.deliverable.findUnique({ where: { id: deliverableId } })
    )?.status;
    expect(
      (
        await outsider.post(`/api/findings/${finding.id}/review`).send({
          status: 'ACCEPTED',
        })
      ).status,
    ).toBe(403);
    const missingDismissalReason = await manager
      .post(`/api/findings/${finding.id}/review`)
      .send({ status: 'DISMISSED' });
    expect(missingDismissalReason.status).toBe(400);
    const reviewedFinding = await manager
      .post(`/api/findings/${finding.id}/review`)
      .send({ status: 'ACCEPTED' });
    expect(reviewedFinding.status).toBe(201);
    expect(reviewedFinding.body.finding.reviewStatus).toBe('ACCEPTED');
    expect(
      (await manager.get(`/api/versions/${versionTwo.id}`)).body.version
        .automatedFindings[0].code,
    ).toBe('MISSING_DISCLOSURE');
    expect(
      (await database.deliverable.findUnique({ where: { id: deliverableId } }))
        ?.status,
    ).toBe(statusBeforeFindingReview);
    expect(
      await database.reviewApproval.count({
        where: { versionId: versionTwo.id },
      }),
    ).toBe(0);

    const approved = await manager
      .post(`/api/versions/${versionTwo.id}/agency-approval`)
      .send({ decision: 'APPROVED' });
    expect(approved.status).toBe(201);

    const brandLink = await manager
      .post(`/api/versions/${versionTwo.id}/brand-review-links`)
      .send({ reviewerName: 'Brand Lead', reviewerEmail: 'lead@brand.test' });
    expect(brandLink.status).toBe(201);
    const token = brandLink.body.brandReviewLink.token as string;
    expect(token.length).toBeGreaterThan(30);

    const brandDecision = await request(app.getHttpServer())
      .post(`/api/brand-review/${token}/decision`)
      .send({ decision: 'APPROVED' });
    expect(brandDecision.status).toBe(201);
    expect(brandDecision.body.approval.stage).toBe('BRAND');
    expect(
      (await database.deliverable.findUnique({ where: { id: deliverableId } }))
        ?.status,
    ).toBe(DeliverableStatus.BRAND_APPROVED);

    const reused = await request(app.getHttpServer())
      .post(`/api/brand-review/${token}/decision`)
      .send({ decision: 'APPROVED' });
    expect(reused.status).toBe(403);
    expect(
      await database.reviewApproval.count({
        where: { versionId: versionOne.id },
      }),
    ).toBe(1);
    expect(
      await database.reviewApproval.count({
        where: { versionId: versionTwo.id },
      }),
    ).toBe(2);
    expect(
      await database.auditEvent.count({
        where: {
          organisationId,
          action: {
            in: [
              'deliverable_version.agency_revision_requested',
              'deliverable_version.agency_approved',
              'deliverable_version.brand_approved',
            ],
          },
        },
      }),
    ).toBe(3);
  });
});
