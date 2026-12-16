/**
 * Shared esbuild plugins for bundling n8ao cleanly alongside browser Three.js CDN importmaps.
 */
export function createN8aoEsbuildPlugin() {
  return {
    name: 'n8ao-three-compat',
    setup(build) {
      // Rewrite three/examples/jsm/* from prebuilt n8ao dist -> external three/addons/* mapped in index.html
      build.onResolve({ filter: /^three\/examples\/jsm\// }, (args) => ({
        path: args.path.replace(/^three\/examples\/jsm\//, 'three/addons/'),
        external: true,
      }));

      // Stub optional pmndrs/postprocessing Pass superclass (we use Three.js EffectComposer + N8AOPass)
      build.onResolve({ filter: /^postprocessing$/ }, () => ({
        path: 'postprocessing-shim',
        namespace: 'n8ao-shim',
      }));

      build.onLoad({ filter: /.*/, namespace: 'n8ao-shim' }, () => ({
        contents: 'export class Pass { constructor() {} }',
        loader: 'js',
      }));
    },
  };
}
