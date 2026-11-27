// Laboratory adapter only: reproduce the existing Vercel header rules on the
// built frontend. No Vercel runtime, external rewrite or proxy is simulated.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
const rules = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')).headers;
const exact = (source) => {
  const matches = rules.filter(r => r.source === source);
  if (matches.length !== 1) throw new Error('Unexpected header rules');
  return matches[0].headers;
};
const globalHeaders = exact('/(.*)');
const resetHeaders = exact('/reset-password');
const expected = {'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
if (globalHeaders.length !== Object.keys(expected).length || globalHeaders.some(({key,value}) => expected[key] !== value) || resetHeaders.length !== 1 || resetHeaders[0].key !== 'X-Robots-Tag' || resetHeaders[0].value !== 'noindex, nofollow') throw new Error('Unexpected headers');
export default defineConfig({plugins:[{name:'af08-existing-host-header-emulation',configurePreviewServer(server) {
  server.middlewares.use((req,res,next) => {
    for (const {key,value} of globalHeaders) res.setHeader(key,value);
    if (req.url === '/reset-password') for (const {key,value} of resetHeaders) res.setHeader(key,value);
    next();
  });
}}]});
