// pm2 config for the Bellwether worker.
// Usage from the repo root:
//   cp deploy/bellwether-worker.env.example .env.worker   # then fill it, chmod 600
//   npx pm2 start deploy/ecosystem.config.cjs
//   npx pm2 save
// Logs: npx pm2 logs bellwether-worker
module.exports = {
  apps: [
    {
      name: 'bellwether-worker',
      cwd: `${__dirname}/..`,
      script: 'src/features/worker/main.ts',
      interpreter: 'node',
      interpreter_args: '--import tsx',
      env: { NODE_ENV: 'production' },
      env_file: `${__dirname}/../.env.worker`,
      autorestart: true,
      restart_delay: 5000,
    },
  ],
}
