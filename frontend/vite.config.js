import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
export default defineConfig({
 server: {proxy: {'/api/chat':'http://127.0.0.1:3000','/api/auth':'http://127.0.0.1:3000', '/api/seller':'http://127.0.0.1:3000', '/api/catalog':'http://127.0.0.1:3000', '/api/demo':'http://127.0.0.1:3000', '/api':'http://127.0.0.1:8000'}},
 build: {rollupOptions: {input: {
  lab: fileURLToPath(new URL('./index.html', import.meta.url)),
  annotate: fileURLToPath(new URL('./annotate.html', import.meta.url)),
  store: fileURLToPath(new URL('./store.html', import.meta.url)),
  tryOn: fileURLToPath(new URL('./try-on.html', import.meta.url)),
  seller: fileURLToPath(new URL('./seller.html', import.meta.url)),
  account: fileURLToPath(new URL('./account.html', import.meta.url)),
 }}},
});
