import { preloadSignedInShell } from './routeChunks';
import { readSignedInShellHint, shouldPreloadSignedInShell } from './signedInShellHint';
import { currentRouterPathname } from './routerPath';

const pathname = currentRouterPathname();
if (shouldPreloadSignedInShell(pathname, readSignedInShellHint())) {
  preloadSignedInShell(pathname);
}
