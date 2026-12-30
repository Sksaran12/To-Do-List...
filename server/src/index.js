import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3001;
const { app, store } = await createApp();

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Daily Todo API running at http://localhost:${PORT}`);
  console.log(`Database: ${process.env.DB_PATH || 'server/data/todo.db'}`);
});

function shutdown() {
  server.close(() => {
    store.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
