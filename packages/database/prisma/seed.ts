import {
  MembershipRole,
  PrismaClient,
  RequirementKind,
  RequirementType,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.upsert({
    where: { email: 'manager@demo.campaignproof.local' },
    update: {},
    create: {
      email: 'manager@demo.campaignproof.local',
      displayName: 'Demo Manager',
      passwordHash: 'DEMO_ACCOUNT_AUTH_NOT_IMPLEMENTED',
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
      socialAccounts: {
        create: { platform: 'INSTAGRAM', handle: '@ari.creates' },
      },
    },
  });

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
        deliverables: {
          create: {
            organisationId: organisation.id,
            title: 'Launch Reel',
            format: 'REEL',
          },
        },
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
