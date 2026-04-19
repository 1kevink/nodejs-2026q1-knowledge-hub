import { StatusCodes } from 'http-status-codes';
import { request } from './lib';
import {
  getTokenAndUserId,
  removeTokenUser,
  shouldAuthorizationBeTested,
} from './utils';
import {
  usersRoutes,
  articlesRoutes,
  categoriesRoutes,
  commentsRoutes,
} from './endpoints';

const commonHeaders = { Accept: 'application/json' };

describe('Pagination & Sorting (e2e)', () => {
  let mockUserId: string | undefined;

  beforeAll(async () => {
    if (shouldAuthorizationBeTested) {
      const result = await getTokenAndUserId(request);
      commonHeaders['Authorization'] = result.token;
      mockUserId = result.mockUserId;
    }
  });

  afterAll(async () => {
    if (mockUserId) {
      await removeTokenUser(request, mockUserId, commonHeaders);
    }

    if (commonHeaders['Authorization']) {
      delete commonHeaders['Authorization'];
    }
  });

  describe('Users', () => {
    const createdUserIds: string[] = [];

    beforeAll(async () => {
      for (let i = 0; i < 5; i++) {
        const res = await request
          .post(usersRoutes.create)
          .set(commonHeaders)
          .send({ login: `page_user_${i}`, password: `pass_${i}` });
        createdUserIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdUserIds) {
        await request.delete(usersRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should return plain array without pagination params', async () => {
      const res = await request.get(usersRoutes.getAll).set(commonHeaders);
      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body).toBeInstanceOf(Array);
    });

    it('should return paginated response with page and limit', async () => {
      const res = await request
        .get(`${usersRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('page', 1);
      expect(res.body).toHaveProperty('limit', 2);
      expect(res.body).toHaveProperty('total');
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
    });

    it('should return correct page of results', async () => {
      const page1 = await request
        .get(`${usersRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      const page2 = await request
        .get(`${usersRoutes.getAll}?page=2&limit=2`)
        .set(commonHeaders);

      expect(page1.body.data.length).toBe(2);
      expect(page2.body.data.length).toBe(2);

      const page1Ids = page1.body.data.map((u) => u.id);
      const page2Ids = page2.body.data.map((u) => u.id);
      const overlap = page1Ids.filter((id) => page2Ids.includes(id));
      expect(overlap.length).toBe(0);
    });

    it('should sort users by login ascending', async () => {
      const res = await request
        .get(`${usersRoutes.getAll}?sortBy=login&order=asc`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body).toBeInstanceOf(Array);

      const logins = res.body.map((u) => u.login);
      const sorted = [...logins].sort();
      expect(logins).toEqual(sorted);
    });

    it('should sort users by login descending', async () => {
      const res = await request
        .get(`${usersRoutes.getAll}?sortBy=login&order=desc`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);

      const logins = res.body.map((u) => u.login);
      const sorted = [...logins].sort().reverse();
      expect(logins).toEqual(sorted);
    });

    it('should combine sorting with pagination', async () => {
      const res = await request
        .get(`${usersRoutes.getAll}?sortBy=login&order=asc&page=1&limit=3`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.length).toBeLessThanOrEqual(3);
      expect(res.body.total).toBeGreaterThanOrEqual(5);

      const logins = res.body.data.map((u) => u.login);
      const sorted = [...logins].sort();
      expect(logins).toEqual(sorted);
    });
  });

  describe('Articles', () => {
    const createdArticleIds: string[] = [];

    beforeAll(async () => {
      for (let i = 0; i < 4; i++) {
        const res = await request
          .post(articlesRoutes.create)
          .set(commonHeaders)
          .send({
            title: `Article_${String.fromCharCode(68 - i)}`,
            content: `Content ${i}`,
            status: i % 2 === 0 ? 'draft' : 'published',
            tags: [],
          });
        createdArticleIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdArticleIds) {
        await request.delete(articlesRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should paginate articles', async () => {
      const res = await request
        .get(`${articlesRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
      expect(res.body.page).toBe(1);
      expect(res.body.limit).toBe(2);
      expect(res.body.total).toBeGreaterThanOrEqual(4);
    });

    it('should sort articles by title', async () => {
      const res = await request
        .get(`${articlesRoutes.getAll}?sortBy=title&order=asc`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);

      const titles = res.body.map((a) => a.title);
      const sorted = [...titles].sort();
      expect(titles).toEqual(sorted);
    });

    it('should combine filtering with pagination', async () => {
      const res = await request
        .get(`${articlesRoutes.getAll}?status=draft&page=1&limit=10`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.every((a) => a.status === 'draft')).toBe(true);
    });
  });

  describe('Categories', () => {
    const createdCategoryIds: string[] = [];

    beforeAll(async () => {
      for (let i = 0; i < 3; i++) {
        const res = await request
          .post(categoriesRoutes.create)
          .set(commonHeaders)
          .send({
            name: `Cat_${String.fromCharCode(67 - i)}`,
            description: `Description ${i}`,
          });
        createdCategoryIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdCategoryIds) {
        await request.delete(categoriesRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should paginate categories', async () => {
      const res = await request
        .get(`${categoriesRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
      expect(res.body).toHaveProperty('total');
    });

    it('should sort categories by name descending', async () => {
      const res = await request
        .get(`${categoriesRoutes.getAll}?sortBy=name&order=desc`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);

      const names = res.body.map((c) => c.name);
      const sorted = [...names].sort().reverse();
      expect(names).toEqual(sorted);
    });
  });

  describe('Comments', () => {
    let testArticleId: string;
    const createdCommentIds: string[] = [];

    beforeAll(async () => {
      const articleRes = await request
        .post(articlesRoutes.create)
        .set(commonHeaders)
        .send({
          title: 'Pagination Test Article',
          content: 'Content',
          tags: [],
        });
      testArticleId = articleRes.body.id;

      for (let i = 0; i < 4; i++) {
        const res = await request
          .post(commentsRoutes.create)
          .set(commonHeaders)
          .send({
            content: `Comment_${String.fromCharCode(68 - i)}`,
            articleId: testArticleId,
          });
        createdCommentIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdCommentIds) {
        await request.delete(commentsRoutes.delete(id)).set(commonHeaders);
      }
      if (testArticleId) {
        await request
          .delete(articlesRoutes.delete(testArticleId))
          .set(commonHeaders);
      }
    });

    it('should paginate comments', async () => {
      const res = await request
        .get(`${commentsRoutes.getByArticle(testArticleId)}&page=1&limit=2`)
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
      expect(res.body).toHaveProperty('total');
      expect(res.body.total).toBeGreaterThanOrEqual(4);
    });

    it('should sort comments by content ascending', async () => {
      const res = await request
        .get(
          `${commentsRoutes.getByArticle(testArticleId)}&sortBy=content&order=asc`,
        )
        .set(commonHeaders);

      expect(res.status).toBe(StatusCodes.OK);

      const contents = res.body.map((c) => c.content);
      const sorted = [...contents].sort();
      expect(contents).toEqual(sorted);
    });
  });
});
