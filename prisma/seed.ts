import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcryptjs';
import { Pool } from 'pg';
const { PrismaClient } = require('@prisma/client');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set');
}

const pool = new Pool({ connectionString: databaseUrl });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Start seeding...');

  const hashedPassword = await hash('password123', 10);

  const usersSeed = [
    { login: 'admin@example.com', role: 'ADMIN' },
    { login: 'editor@example.com', role: 'EDITOR' },
    { login: 'viewer@example.com', role: 'VIEWER' },
  ];

  const usersByLogin = new Map<string, string>();
  for (const user of usersSeed) {
    const created = await prisma.user.upsert({
      where: { login: user.login },
      update: { role: user.role, password: hashedPassword },
      create: {
        login: user.login,
        password: hashedPassword,
        role: user.role,
      },
    });
    usersByLogin.set(user.login, created.id);
  }

  const categoriesSeed = [
    {
      name: 'Technology',
      description: 'Articles about technology and innovation',
    },
    {
      name: 'Science',
      description: 'Discoveries and research in various scientific fields',
    },
    {
      name: 'Art & Culture',
      description: 'Exploration of art, history, and cultural phenomena',
    },
  ];

  const categoriesByName = new Map<string, string>();
  for (const category of categoriesSeed) {
    const created = await prisma.category.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: category,
    });
    categoriesByName.set(category.name, created.id);
  }

  const tagsSeed = ['Programming', 'Web Development', 'AI', 'Space', 'History'];
  const tagsByName = new Map<string, string>();
  for (const tagName of tagsSeed) {
    const created = await prisma.tag.upsert({
      where: { name: tagName },
      update: {},
      create: { name: tagName },
    });
    tagsByName.set(tagName, created.id);
  }

  const articlesSeed = [
    {
      title: 'The Future of AI',
      content: 'A deep dive into the advancements and potential of artificial intelligence.',
      status: 'PUBLISHED',
      authorLogin: 'admin@example.com',
      categoryName: 'Technology',
      tagNames: ['AI', 'Programming'],
    },
    {
      title: 'Understanding Quantum Physics',
      content: 'An introductory guide to the mysterious world of quantum mechanics.',
      status: 'DRAFT',
      authorLogin: 'editor@example.com',
      categoryName: 'Science',
      tagNames: ['Space'],
    },
    {
      title: 'Modern Art Movements',
      content: 'Exploring the key movements and figures in 20th-century art.',
      status: 'ARCHIVED',
      authorLogin: 'admin@example.com',
      categoryName: 'Art & Culture',
      tagNames: ['History'],
    },
    {
      title: 'Learning Node.js',
      content: 'A comprehensive guide to learning Node.js for web development.',
      status: 'PUBLISHED',
      authorLogin: 'editor@example.com',
      categoryName: 'Technology',
      tagNames: ['Programming', 'Web Development'],
    },
    {
      title: 'History of Ancient Civilizations',
      content: 'A look into the rise and fall of ancient societies.',
      status: 'DRAFT',
      authorLogin: 'viewer@example.com',
      categoryName: 'Art & Culture',
      tagNames: ['History'],
    },
  ];

  // Reset comments/articles so repeated seeds do not duplicate data.
  await prisma.comment.deleteMany();
  await prisma.article.deleteMany();

  const articlesByTitle = new Map<string, string>();
  for (const article of articlesSeed) {
    const authorId = usersByLogin.get(article.authorLogin);
    const categoryId = categoriesByName.get(article.categoryName);
    if (!authorId || !categoryId) {
      throw new Error(`Missing relation for article "${article.title}"`);
    }

    const tagIds = article.tagNames
      .map(tagName => tagsByName.get(tagName))
      .filter((tagId): tagId is string => Boolean(tagId));

    const created = await prisma.article.create({
      data: {
        title: article.title,
        content: article.content,
        status: article.status,
        authorId,
        categoryId,
        tags: {
          connect: tagIds.map(id => ({ id })),
        },
      },
    });
    articlesByTitle.set(article.title, created.id);
  }

  const commentsSeed = [
    {
      content: 'Great article on AI!',
      authorLogin: 'viewer@example.com',
      articleTitle: 'The Future of AI',
    },
    {
      content: 'Very insightful, looking forward to more.',
      authorLogin: 'admin@example.com',
      articleTitle: 'The Future of AI',
    },
    {
      content: 'I enjoyed the art history overview.',
      authorLogin: 'editor@example.com',
      articleTitle: 'Modern Art Movements',
    },
  ];

  for (const comment of commentsSeed) {
    const authorId = usersByLogin.get(comment.authorLogin);
    const articleId = articlesByTitle.get(comment.articleTitle);
    if (!authorId || !articleId) {
      throw new Error(`Missing relation for comment "${comment.content}"`);
    }

    await prisma.comment.create({
      data: {
        content: comment.content,
        authorId,
        articleId,
      },
    });
  }

  console.log('Seeded:', {
    users: usersSeed.length,
    categories: categoriesSeed.length,
    tags: tagsSeed.length,
    articles: articlesSeed.length,
    comments: commentsSeed.length,
  });
  console.log('Seeding finished.');
}

main()
  .catch(error => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
