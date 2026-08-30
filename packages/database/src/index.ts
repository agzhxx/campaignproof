import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  campaignProofPrisma?: PrismaClient;
};

export const prisma = globalForPrisma.campaignProofPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.campaignProofPrisma = prisma;
}

export * from '@prisma/client';
