// A tiny service whose env usage is fully documented in ../.env.example
export function start(): void {
  const port = Number(process.env.PORT ?? '3000');
  const databaseUrl = process.env['DATABASE_URL'];
  console.log('starting on', port, 'with', databaseUrl ? 'database configured' : 'no database');
}
