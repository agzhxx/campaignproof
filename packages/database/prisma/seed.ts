import {
  AssignmentStatus,
  MembershipRole,
  PrismaClient,
  RequirementKind,
  RequirementType,
} from '@prisma/client';
import { hash } from '@node-rs/argon2';

const prisma = new PrismaClient();

async function main() {
  const demoPassword = process.env.DEMO_PASSWORD ?? 'CampaignProofDemo2026!';
  const passwordHash = await hash(demoPassword, {
    algorithm: 2,
    memoryCost: 19_456,
    timeCost: 2,
    outputLen: 32,
    parallelism: 1,
  });
  const user = await prisma.user.upsert({
    where: { email: 'manager@demo.campaignproof.local' },
    update: { passwordHash, displayName: 'Demo Manager' },
    create: {
      email: 'manager@demo.campaignproof.local',
      displayName: 'Demo Manager',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const creatorUser = await prisma.user.upsert({
    where: { email: 'creator@demo.campaignproof.local' },
    update: { passwordHash, displayName: 'Ari Creator' },
    create: {
      email: 'creator@demo.campaignproof.local',
      displayName: 'Ari Creator',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const organisation = await prisma.organisation.upsert({
    where: { slug: 'northstar-creator-agency' },
    update: {},
    create: {
      name: 'Northstar Creator Agency',
      slug: 'northstar-creator-agency',
      timezone: 'Asia/Almaty',
    },
  });

  await prisma.membership.upsert({
    where: {
      organisationId_userId: {
        organisationId: organisation.id,
        userId: user.id,
      },
    },
    update: { role: MembershipRole.OWNER },
    create: {
      organisationId: organisation.id,
      userId: user.id,
      role: MembershipRole.OWNER,
    },
  });

  let brand = await prisma.brand.findFirst({
    where: { organisationId: organisation.id, name: 'Vela Energy' },
  });
  brand ??= await prisma.brand.create({
    data: {
      organisationId: organisation.id,
      name: 'Vela Energy',
      contactName: 'Mira Brand',
      contactEmail: 'brand@demo.campaignproof.local',
    },
  });

  let creator = await prisma.creator.findFirst({
    where: {
      organisationId: organisation.id,
      email: 'creator@demo.campaignproof.local',
    },
  });
  creator ??= await prisma.creator.create({
    data: {
      organisationId: organisation.id,
      displayName: 'Ari Creator',
      email: 'creator@demo.campaignproof.local',
      userId: creatorUser.id,
      socialAccounts: {
        create: { platform: 'INSTAGRAM', handle: '@ari.creates' },
      },
    },
  });
  if (creator.userId !== creatorUser.id) {
    creator = await prisma.creator.update({
      where: { id: creator.id },
      data: { userId: creatorUser.id },
    });
  }

  let campaign = await prisma.campaign.findFirst({
    where: { organisationId: organisation.id, name: 'Vela Summer Launch' },
  });
  campaign ??= await prisma.campaign.create({
    data: {
      organisationId: organisation.id,
      brandId: brand.id,
      name: 'Vela Summer Launch',
      objective:
        'Introduce the Vela summer product line with an authentic short-form video.',
      budgetMinor: 18_000_000n,
      currency: 'KZT',
      requirements: {
        create: [
          {
            kind: RequirementKind.REQUIRED,
            type: RequirementType.HASHTAG,
            value: '#VelaSummer',
            position: 0,
          },
          {
            kind: RequirementKind.REQUIRED,
            type: RequirementType.DISCLOSURE,
            value: '#ad',
            position: 1,
          },
        ],
      },
    },
  });

  const assignment = await prisma.assignment.findUnique({
    where: {
      campaignId_creatorId: { campaignId: campaign.id, creatorId: creator.id },
    },
  });
  if (!assignment) {
    await prisma.assignment.create({
      data: {
        organisationId: organisation.id,
        campaignId: campaign.id,
        creatorId: creator.id,
        feeMinor: 5_000_000n,
        currency: 'KZT',
        status: AssignmentStatus.ACCEPTED,
        acceptedAt: new Date(),
        deliverables: {
          create: {
            organisationId: organisation.id,
            title: 'Launch Reel',
            format: 'REEL',
          },
        },
      },
    });
  } else {
    await prisma.assignment.update({
      where: { id: assignment.id },
      data: {
        status: AssignmentStatus.ACCEPTED,
        acceptedAt: assignment.acceptedAt ?? new Date(),
      },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
