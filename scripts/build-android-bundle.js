const Metro = require('metro');
const path = require('path');

async function build() {
  const config = await Metro.loadConfig({
    config: require.resolve('../metro.config.js'),
  });

  await Metro.runBuild(config, {
    entry: './index.ts',
    out: path.resolve(__dirname, '../android/app/src/main/assets/index.android.bundle'),
    platform: 'android',
    dev: false,
    minify: true,
  });

  console.log('Android bundle generated successfully!');
}

build().catch(err => {
  console.error('Bundle generation failed:', err);
  process.exit(1);
});
