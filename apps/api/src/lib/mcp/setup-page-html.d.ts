// TypeScript 7.0 types HTML imports as Bun bundles even with the text loader.
declare module '#lib/mcp/setup-page.html' {
  const template: string;
  export default template;
}
