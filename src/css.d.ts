// Side-effect and CSS-module imports (web-only styles) aren't covered by expo/tsconfig.base
// until `expo start` generates expo-env.d.ts, so a clean checkout (CI) failed `tsc` on them.
declare module '*.css';
declare module '*.module.css' {
  const classes: { readonly [key: string]: string };
  export default classes;
}
