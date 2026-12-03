const nextVitals = require("eslint-config-next/core-web-vitals");
const nextTypeScript = require("eslint-config-next/typescript");

module.exports = [
  ...nextVitals,
  ...nextTypeScript,
  { rules: { "no-console": "warn" } },
];
