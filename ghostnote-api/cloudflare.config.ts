import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'ghostnote-api',
    compatibilityDate: '2026-12-17',
    entrypoint,
    env: {
      MY_KV: bindings.kv({
        id: '61f060b0021d4e189776b5ec2e841052'
      }),
    }
  }
})