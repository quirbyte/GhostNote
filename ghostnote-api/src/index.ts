import { Hono } from 'hono'
import { zValidator } from "@hono/zod-validator"
import z from "zod"
import { cors } from 'hono/cors'

type Bindings = {
  MY_KV: KVNamespace
}

const zSecrets = z.object({
  ciphertext: z.string().nonempty().max(20000),
  iv: z.string().nonempty(),
  ttl: z.int().min(60).max(86400).default(3600)
})

const app = new Hono<{ Bindings: Bindings }>()

app.use("/api/*", cors({
  origin: "https://ghostnote-two.vercel.app",
}))

app.post("/api/secrets", zValidator('json', zSecrets), async (c) => {
  const { ciphertext, iv, ttl } = c.req.valid('json')
  const id = crypto.randomUUID().replaceAll('-', '').slice(0, 12)
  await c.env.MY_KV.put(id, JSON.stringify({ ciphertext, iv }), { expirationTtl: ttl })
  return c.json({ id }, 201)
})

app.get("/api/secrets/:id", async (c) => {
  const id = c.req.param('id')
  const raw = await c.env.MY_KV.get(id)
  if (!raw) {
    return c.json({ error: 'Secret not found or already destroyed' }, 404)
  }
  await c.env.MY_KV.delete(id)
  return c.json(JSON.parse(raw), 200)
})

export default app