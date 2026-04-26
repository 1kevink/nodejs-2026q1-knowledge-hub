import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryService } from './category.service';

describe('CategoryService', () => {
  let service: CategoryService;

  const prismaMock = {
    client: {
      category: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: CategoryService,
          useFactory: () => new CategoryService(prismaMock as any),
        },
      ],
    }).compile();

    service = module.get<CategoryService>(CategoryService);
    vi.clearAllMocks();
  });

  it('creates category with provided fields', async () => {
    prismaMock.client.category.create.mockResolvedValue({
      id: 'c1',
      name: 'Backend',
      description: 'Backend category',
    });

    const result = await service.create({
      name: 'Backend',
      description: 'Backend category',
    });

    expect(prismaMock.client.category.create).toHaveBeenCalledWith({
      data: {
        name: 'Backend',
        description: 'Backend category',
      },
    });
    expect(result.id).toBe('c1');
  });

  it('throws NotFoundException when category id does not exist', async () => {
    prismaMock.client.category.findUnique.mockResolvedValue(null);

    await expect(service.findById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('maps prisma P2025 to NotFoundException on delete', async () => {
    prismaMock.client.category.delete.mockRejectedValue({ code: 'P2025' });

    await expect(service.delete('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
