import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  it('throws when DATABASE_URL is not set', () => {
    delete process.env.DATABASE_URL;

    expect(() => new PrismaService()).toThrow('DATABASE_URL is not set');
  });

  it('disconnects prisma client and pool on module destroy', async () => {
    const service = Object.create(PrismaService.prototype) as PrismaService;
    const disconnect = vi.fn();
    const poolEnd = vi.fn();
    Object.assign(service as any, {
      client: { $disconnect: disconnect },
      pool: { end: poolEnd },
    });

    await service.onModuleDestroy();

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(poolEnd).toHaveBeenCalledTimes(1);
  });
});
