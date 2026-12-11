import { defineConfig, loadEnv } from 'vite';
import { createTranslationHandler } from './server/translation.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'DEEPSEEK_');
  return {
    plugins: [{
      name: 'local-translation-api',
      configureServer(server) {
        const handle = createTranslationHandler(env);
        server.middlewares.use((req, res, next) => {
          if (!handle(req, res)) next();
        });
      },
    }],
  };
});
