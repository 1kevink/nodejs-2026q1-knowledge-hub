import { authRoutes } from '../endpoints';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');

const elevateUserToAdmin = async (userId: string) => {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { role: 'ADMIN' },
    });
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
};

const getTokenAndUserId = async (request) => {
  const createUserDto = {
    login: `TEST_AUTH_LOGIN_${Date.now()}`,
    password: 'Tu6!@#%&',
  };

  // create user
  const signupResponse = await request
    .post(authRoutes.signup)
    .set('Accept', 'application/json')
    .send(createUserDto);
  const {
    body: { id: mockUserId, role: createdRole },
  } = signupResponse;

  if (mockUserId === undefined) {
    throw new Error('Authorization is not implemented');
  }

  if (createdRole !== 'admin') {
    await elevateUserToAdmin(mockUserId);
  }

  // get token
  const {
    body: { accessToken, refreshToken },
  } = await request
    .post(authRoutes.login)
    .set('Accept', 'application/json')
    .send(createUserDto);

  if (accessToken === undefined) {
    throw new Error('Authorization is not implemented');
  }

  const token = `Bearer ${accessToken}`;

  return {
    token,
    accessToken,
    refreshToken,
    mockUserId,
    login: createUserDto.login,
  };
};

export default getTokenAndUserId;
