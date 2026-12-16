module.exports = ({ env }) => ({
  connection: {
    client: 'postgres',
    connection: {
      host: env('DATABASE_HOST'),
      port: env.int('DATABASE_PORT', 5432),
      database: env('DATABASE_NAME'),
      user: env('DATABASE_USERNAME'),
      password: env('DATABASE_PASSWORD'),

      ssl: env.bool('DATABASE_SSL', true) && {
        ca: env('DATABASE_SSL_CA', undefined),
        rejectUnauthorized: env.bool(
          'DATABASE_SSL_REJECT_UNAUTHORIZED',
          true
        ),
      },

      schema: env('DATABASE_SCHEMA', 'public'),
    },

    pool: {
      min: 0,
      max: 10,
    },

    acquireConnectionTimeout: 60000,
  },
});