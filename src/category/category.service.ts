import { Injectable, NotFoundException } from '@nestjs/common';
import { Category } from '../common/interfaces';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<Category[]> {
    return this.prisma.client.category.findMany();
  }

  async findById(id: string): Promise<Category> {
    const category = await this.prisma.client.category.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException(`Category with id ${id} not found`);
    }
    return category;
  }

  async create(dto: CreateCategoryDto): Promise<Category> {
    return this.prisma.client.category.create({
      data: {
        name: dto.name,
        description: dto.description,
      },
    });
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
    await this.findById(id);
    return this.prisma.client.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
      },
    });
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.client.category.delete({ where: { id } });
    } catch (error: any) {
      if (error?.code === 'P2025') {
        throw new NotFoundException(`Category with id ${id} not found`);
      }
      throw error;
    }
  }
}
