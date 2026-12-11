// Collector standing in for node:test inside re-run suite files (hooks.mjs).
export function test(name, fn) {
  globalThis.__declaredCollected.push({ name, fn, file: globalThis.__declaredFile });
}
export default test;
