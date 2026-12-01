/**
 * 4.0 switched habits off (app.js HABITS_ON). The old code stays in the app so it can be switched back on, and the tests that
 * cover it stay too: they run with habits on. `test.use(habitsOn)` in a describe (or a file) does it.
 */
const PORT = Number(process.env.PORT || 8080);
export const habitsOn = {
  storageState: { cookies: [], origins: [{ origin: 'http://localhost:' + PORT, localStorage: [{ name: 'aw_habits_on', value: '1' }] }] },
};
