#!/usr/bin/env node
// Print a spring as CSS custom properties.
//   node css-easing.mjs                 -> the three presets (this is how core/smooth.css is made)
//   node css-easing.mjs drawer 0.4 0.9  -> --spring-drawer with response 0.4 s, damping ratio 0.9
import { presets } from '../core/smooth.js';
import { cssSpring } from '../core/web.js';

const [name, response, dampingRatio] = process.argv.slice(2);
const springs = name ? { [name]: { response: Number(response), dampingRatio: Number(dampingRatio) } } : presets;

console.log(':root {');
for (const [key, spring] of Object.entries(springs)) {
  if (!(spring.response > 0) || !(spring.dampingRatio > 0)) {
    console.error('usage: css-easing.mjs [name response dampingRatio]');
    process.exit(1);
  }
  const { easing, duration } = cssSpring(spring);
  console.log(`  --spring-${key}: ${easing};\n  --spring-${key}-duration: ${duration}s;`);
}
console.log('}');
