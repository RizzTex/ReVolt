import jwt from 'jsonwebtoken';

const testSecret = 'test-secret';
const prodSecret = 'dev-secret-change-in-production';

const token1 = jwt.sign({ userId: 1, role: 'admin' }, testSecret, { expiresIn: '1h' });
const token2 = jwt.sign({ userId: 1, role: 'admin' }, prodSecret, { expiresIn: '1h' });

console.log('Token with test-secret:', token1);
console.log('Token with dev-secret:', token2);

try {
  const decoded = jwt.verify(token1, prodSecret);
  console.log('test-secret token verified with prod-secret: SUCCESS');
} catch (e) {
  console.log('test-secret token verified with prod-secret: FAIL -', e.message);
}

try {
  const decoded = jwt.verify(token2, testSecret);
  console.log('prod-secret token verified with test-secret: SUCCESS');
} catch (e) {
  console.log('prod-secret token verified with test-secret: FAIL -', e.message);
}
