#!/usr/bin/env node
/**
 * 饷数 feeshinedatum API → WorkBuddy MCP（零依赖，仅需 Node >= 18）
 *
 * env:
 *   FEESHINE_BASE_URL     默认 http://service.feeshine.com
 *   FEESHINE_API_PREFIX   默认 /prod-api（最终形如 http://service.feeshine.com/prod-api/system/role/list）
 *   FEESHINE_TOKEN        可选预置 Token
 *   FEESHINE_CATALOG      api-catalog.json 路径
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import readline from 'readline'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const catalogPath = process.env.FEESHINE_CATALOG || path.resolve(__dirname, '..', 'api-catalog.json')
const baseUrl = (process.env.FEESHINE_BASE_URL || 'http://service.feeshine.com').replace(/\/$/, '')
// 统一网关前缀：catalog 里是 /system/role/list，实际请求拼成 /prod-api/system/role/list
const rawPrefix = process.env.FEESHINE_API_PREFIX
const apiPrefix = (rawPrefix === undefined || rawPrefix === null || rawPrefix === ''
  ? '/prod-api'
  : rawPrefix).replace(/\/$/, '') || '/prod-api'

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
const flatApis = []
for (const m of catalog.modules || []) {
  for (const a of m.apis || []) {
    flatApis.push({ ...a, modulePurpose: m.purpose, moduleFile: m.file })
  }
}

let cachedToken = process.env.FEESHINE_TOKEN || ''

function buildUrl(apiPath, queryIn) {
  const query = queryIn ? { ...queryIn } : {}
  let p = apiPath.startsWith('/') ? apiPath : `/${apiPath}`
  p = p.replace(/\{(\w+)\}/g, (_, k) => {
    if (query[k] != null) {
      const v = encodeURIComponent(String(query[k]))
      delete query[k]
      return v
    }
    return `{${k}}`
  })
  const qs = Object.keys(query).length
    ? '?' + Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => Array.isArray(v)
        ? v.map((item) => `${encodeURIComponent(k)}=${encodeURIComponent(item)}`).join('&')
        : `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&')
    : ''
  return `${baseUrl}${apiPrefix}${p}${qs}`
}

async function httpCall({ method, apiPath, query, body, token, timeoutMs }) {
  const url = buildUrl(apiPath, query ? { ...query } : {})
  const headers = { 'Content-Type': 'application/json;charset=UTF-8' }
  const t = token !== undefined ? token : cachedToken
  if (t) headers.Authorization = `Bearer ${t}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 60000)
  try {
    const res = await fetch(url, {
      method: (method || 'GET').toUpperCase(),
      headers,
      body: body != null && (method || 'GET').toUpperCase() !== 'GET' ? JSON.stringify(body) : undefined,
      signal: ctrl.signal
    })
    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      return { httpStatus: res.status, url, data: await res.json() }
    }
    const text = await res.text()
    return { httpStatus: res.status, url, data: text.slice(0, 4000) }
  } finally {
    clearTimeout(timer)
  }
}

function textContent(obj) {
  return {
    content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }]
  }
}

const tools = [
  {
    name: 'api_overview',
    description: '返回饷数 API 鉴权说明、响应约定与常用模块摘要',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'list_modules',
    description: '列出饷数前端全部 API 模块及接口数量',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'search_apis',
    description: '按关键词搜索饷数 API（路径/方法名/说明/模块）',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '关键词，如 warning、客服、export' },
        limit: { type: 'number', description: '最多返回条数，默认 20' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'get_api_detail',
    description: '查看单个接口完整说明：作用、入参、出参、示例',
    inputSchema: {
      type: 'object',
      properties: {
        method: { type: 'string', description: 'GET/POST/PUT/DELETE，可省略' },
        path: { type: 'string', description: '接口路径，如 /vigilance/supplierWarning/list' },
        name: { type: 'string', description: '前端方法名，可选' }
      },
      required: ['path']
    }
  },
  {
    name: 'login_password_token',
    description: '手机号+密码换 Token（无图形验证码，POST /auth/passwordToken），并缓存供 call_api 使用',
    inputSchema: {
      type: 'object',
      properties: {
        username: { type: 'string', description: '登录手机号' },
        password: { type: 'string', description: '密码' },
        rememberMe: { type: 'boolean' }
      },
      required: ['username', 'password']
    }
  },
  {
    name: 'set_token',
    description: '手动设置后续 call_api 使用的 Bearer Token',
    inputSchema: {
      type: 'object',
      properties: { token: { type: 'string', description: 'access_token' } },
      required: ['token']
    }
  },
  {
    name: 'call_api',
    description: '调用饷数后端接口（需先 login_password_token / set_token，或配置 FEESHINE_TOKEN）',
    inputSchema: {
      type: 'object',
      properties: {
        method: { type: 'string', description: 'GET/POST/PUT/DELETE' },
        path: { type: 'string', description: '如 /customer/userStoreData/overviewData' },
        query: { type: 'object', description: 'Query 参数' },
        body: { type: 'object', description: 'JSON Body' },
        timeoutMs: { type: 'number', description: '超时毫秒，默认 60000' }
      },
      required: ['method', 'path']
    }
  }
]

async function callTool(name, args = {}) {
  switch (name) {
    case 'api_overview':
      return textContent({
        project: catalog.project,
        auth: catalog.auth,
        baseUrl,
        apiPrefix,
        tip: '推荐：login_password_token → search_apis → get_api_detail → call_api',
        catalogFile: catalogPath,
        topModules: (catalog.modules || []).slice(0, 10).map((m) => ({
          file: m.file, purpose: m.purpose, apiCount: m.apiCount
        }))
      })
    case 'list_modules':
      return textContent({
        baseUrl,
        moduleCount: catalog.modules.length,
        apiCount: flatApis.length,
        modules: catalog.modules.map((m) => ({
          file: m.file, purpose: m.purpose, apiCount: m.apiCount
        }))
      })
    case 'search_apis': {
      const kw = String(args.keyword || '').toLowerCase()
      const max = Number(args.limit) || 20
      const hits = flatApis.filter((a) => {
        const bag = `${a.method} ${a.path} ${a.name} ${a.summary} ${a.purpose} ${a.moduleFile}`.toLowerCase()
        return bag.includes(kw)
      }).slice(0, max)
      return textContent({ keyword: args.keyword, count: hits.length, apis: hits })
    }
    case 'get_api_detail': {
      let hit = flatApis.find((a) => {
        if (args.name && a.name === args.name) return true
        if (args.method && a.method.toUpperCase() !== String(args.method).toUpperCase()) return false
        return a.path === args.path || a.path.includes(args.path)
      })
      if (!hit && args.name) hit = flatApis.find((a) => a.name === args.name)
      if (!hit) return textContent({ error: '未找到接口', ...args })
      return textContent(hit)
    }
    case 'login_password_token': {
      const result = await httpCall({
        method: 'POST',
        apiPath: '/auth/passwordToken',
        body: {
          username: args.username,
          password: args.password,
          rememberMe: !!args.rememberMe
        },
        token: '',
        timeoutMs: 20000
      })
      const data = result.data && result.data.data ? result.data.data : result.data
      if (data && data.access_token) cachedToken = data.access_token
      return textContent({
        ok: !!(data && data.access_token),
        httpStatus: result.httpStatus,
        url: result.url,
        tokenCached: !!cachedToken,
        user: data
          ? {
              userId: data.userId,
              userName: data.userName,
              nickName: data.nickName,
              realName: data.realName,
              phonenumber: data.phonenumber,
              access_token: data.access_token,
              expires_in: data.expires_in
            }
          : result.data
      })
    }
    case 'set_token':
      cachedToken = args.token || ''
      return textContent({ ok: !!cachedToken, tokenCached: !!cachedToken })
    case 'call_api': {
      if (!cachedToken) {
        return textContent({
          error: '未设置 Token。请先 login_password_token 或 set_token，或配置 FEESHINE_TOKEN'
        })
      }
      const result = await httpCall({
        method: args.method,
        apiPath: args.path,
        query: args.query,
        body: args.body,
        timeoutMs: args.timeoutMs
      })
      return textContent(result)
    }
    default:
      return textContent({ error: `未知工具: ${name}` })
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n')
}

function ok(id, result) {
  send({ jsonrpc: '2.0', id, result })
}

function fail(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } })
}

async function handle(msg) {
  if (!msg || typeof msg !== 'object') return
  const { id, method, params } = msg

  if (method === 'initialize') {
    ok(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: '肥饷数据', version: '1.0.0' }
    })
    return
  }
  if (method === 'notifications/initialized' || method === 'initialized') {
    return
  }
  if (method === 'ping') {
    ok(id, {})
    return
  }
  if (method === 'tools/list') {
    ok(id, { tools })
    return
  }
  if (method === 'tools/call') {
    try {
      const name = params && params.name
      const args = (params && params.arguments) || {}
      const result = await callTool(name, args)
      ok(id, result)
    } catch (e) {
      ok(id, textContent({ error: e && e.message ? e.message : String(e) }))
    }
    return
  }
  if (id !== undefined) {
    fail(id, -32601, `Method not found: ${method}`)
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const s = line.trim()
  if (!s) return
  try {
    const msg = JSON.parse(s)
    Promise.resolve(handle(msg)).catch((e) => {
      if (msg && msg.id !== undefined) {
        fail(msg.id, -32000, e && e.message ? e.message : String(e))
      }
    })
  } catch (e) {
    // ignore malformed
  }
})

process.stderr.write(`[feeshine-datum-mcp] ready apis=${flatApis.length} base=${baseUrl}${apiPrefix}\n`)
