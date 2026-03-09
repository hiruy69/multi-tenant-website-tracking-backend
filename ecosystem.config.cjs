/** @type {import('pm2').StartOptions} */
module.exports = {
  apps: [
    {
      name: 'tracking-worker',
      script: 'dist/src/worker/worker.main.js',
      instances: 2,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
