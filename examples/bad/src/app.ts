// Env usage that is NOT documented in ../.env.example
const port = process.env.PORT;
const databaseUrl = process.env['DATABASE_URL'];
const viteUrl = import.meta.env.VITE_API_URL;
const token = process.env.API_TOKEN;
const session = process.env.SESSION_SECRET;
const level = process.env['LOG_LEVEL'];
export default { port, databaseUrl, viteUrl, token, session, level };
