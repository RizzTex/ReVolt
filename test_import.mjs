process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('./src/server.js');
console.log('App imported');
const server = app.listen(3002, () => console.log('Listening on 3002'));
setTimeout(() => { server.close(); console.log('closed'); }, 1000);
