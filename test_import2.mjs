process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('./src/server.js');
console.log('App imported');
const server = app.listen(3002, () => console.log('Listening on 3002'));
setTimeout(async () => {
  const res = await fetch('http://localhost:3002/api/public/health');
  console.log('Health:', await res.json());
  server.close();
  console.log('closed');
}, 1000);
