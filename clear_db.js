const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function clear() {
  try {
    await prisma.comment.deleteMany();
    await prisma.article.deleteMany();
    await prisma.user.deleteMany();
    await prisma.category.deleteMany();
    await prisma.tag.deleteMany();
    console.log('Database cleared');
  } catch (e) {
    console.error('Error clearing database:', e);
  } finally {
    await prisma.$disconnect();
  }
}

clear();
