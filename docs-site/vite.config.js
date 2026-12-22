import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { mdsvex, escapeSvelte } from 'mdsvex';
import { createRequire } from 'node:module';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// mdsvex stays wired for parity with the reference stack and any hand-authored
// `.svx`. The Diataxis doc pages themselves are NOT `.svx`: they are produced by
// scripts/build-docs.mjs (remark/rehype) so arbitrary edits to the repo's
// docs/*.md never need Svelte-brace escaping. See that script's header.
const require = createRequire(import.meta.url);

const Prism = require('prismjs');
const loadLanguages = require('prismjs/components/');

loadLanguages([
  'markup',
  'css',
  'clike',
  'javascript',
  'typescript',
  'tsx',
  'json',
  'bash',
  'diff',
  'yaml'
]);

const ALIASES = {
  ts: 'typescript',
  js: 'javascript',
  sh: 'bash',
  shell: 'bash',
  console: 'bash'
};

function highlighter(code, lang) {
  const language = ALIASES[lang] || lang || 'plain';
  const grammar = Prism.languages[language];

  const html = grammar
    ? Prism.highlight(code, grammar, language)
    : Prism.util.encode(code).toString();

  return `<pre class="code-block language-${language}" data-lang="${language}"><code class="language-${language}">${escapeSvelte(html)}</code></pre>`;
}

export default defineConfig({
  plugins: [
    sveltekit({
      extensions: ['.svelte', '.svx'],
      preprocess: [
        vitePreprocess(),
        mdsvex({
          extensions: ['.svx'],
          smartypants: false,
          highlight: { highlighter }
        })
      ],
      adapter: adapter({
        pages: 'build',
        assets: 'build',
        fallback: '404.html',
        precompress: false,
        strict: true
      })
    })
  ],
  // `@ngraveio/bc-ur` is a Node-era package that reaches for the `Buffer`/`process`
  // globals. We provide those at runtime in the demo (see src/lib/bc-ur-shim.js,
  // loaded before the first dynamic import), so here we only need Vite to
  // pre-bundle the CJS/Node deps into clean ESM. The `<ur-scanner>` package is
  // linked via `file:..`; its leaf deps (bc-ur, jsqr) are resolved from our own
  // node_modules, hence listed as direct dependencies too.
  optimizeDeps: {
    include: ['@ngraveio/bc-ur', 'qrcode', 'buffer', 'jsqr', 'mermaid']
  },
  ssr: {
    noExternal: ['@nkwib/ur-scanner']
  }
});
