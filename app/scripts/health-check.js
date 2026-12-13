'use strict';

try {
  require('dotenv').config();
} catch {
  /* dotenv 未安装时忽略 */
}

const { checkCloudHealth } = require('../src/health');

async function main() {
  const result = await checkCloudHealth();
  console.log(JSON.stringify(result, null, 2));
  if (result.overall === 'degraded') {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ overall: 'error', error: String(error && error.message ? error.message : error) }, null, 2));
  process.exitCode = 1;
});
