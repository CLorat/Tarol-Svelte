declare module '*.css';
declare module '*?raw' {
  const text: string;
  export default text;
}
/** What Vite makes of it: all files that fit, as text. */
interface ImportMeta {
  glob<T>(pattern: string, o: { query: '?raw'; import: 'default'; eager: true }): Record<string, T>;
}
