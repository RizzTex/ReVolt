process.env.DB_PATH = './revolt.sqlite';
const { default: app } = await import('./src/server.js');
console.log('App imported');
// The server module has its own db but doesn't export it
// Let's check if we can access it somehow
console.log('app type:', typeof app);
