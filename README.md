# wecan-datum-mcp · 饷数（肥饷数据）API MCP

零依赖 MCP（只需 **Node.js ≥ 18**）。把饷数 / `feeshinedatum` 的接口目录与真实调用能力接到 **Cursor / WorkBuddy** 等 MCP 客户端，可直接搜索接口并调用后端。

仓库：<https://github.com/hnwecan/wecan-datum-mcp>

## 工具

| 工具 | 作用 |
| --- | --- |
| `api_overview` | 鉴权约定、模块摘要 |
| `list_modules` | 全部模块列表 |
| `search_apis` | 关键词搜接口（路径/方法名/说明） |
| `get_api_detail` | 单接口入参/出参/示例 |
| `login_password_token` | 手机号+密码取 Token（无验证码） |
| `set_token` | 手动设 Token |
| `call_api` | 真实调用后端 |

## 快速开始

```bash
git clone https://github.com/hnwecan/wecan-datum-mcp.git
cd wecan-datum-mcp
node src/server.js
```

默认读取仓库根目录 `api-catalog.json`。可用环境变量覆盖：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `FEESHINE_BASE_URL` | `http://service.feeshine.com` | 网关根地址 |
| `FEESHINE_API_PREFIX` | `/prod-api` | 统一前缀 |
| `FEESHINE_CATALOG` | `./api-catalog.json` | 接口目录 JSON |
| `FEESHINE_TOKEN` | （空） | 预置 Bearer Token（可选） |

最终请求形如：`http://service.feeshine.com/prod-api/system/role/list`

## 接入 Cursor

在用户目录创建或合并 `~/.cursor/mcp.json`（Windows：`C:\Users\<你>\.cursor\mcp.json`）：

```json
{
  "mcpServers": {
    "肥饷数据": {
      "command": "node",
      "args": ["C:/path/to/wecan-datum-mcp/src/server.js"],
      "env": {
        "FEESHINE_BASE_URL": "http://service.feeshine.com",
        "FEESHINE_API_PREFIX": "/prod-api",
        "FEESHINE_CATALOG": "C:/path/to/wecan-datum-mcp/api-catalog.json"
      }
    }
  }
}
```

保存后 **重启 Cursor / 重载 MCP**，在对话里即可让助手调用 `search_apis`、`get_api_detail`、`call_api`。

本地开发若仍使用 `C:\饷数的API大全\workbuddy-mcp`，把上面路径换成该目录即可。

## 接入 WorkBuddy

打开 WorkBuddy → MCP 服务管理，粘贴同样结构的 `mcpServers` 配置并启用「肥饷数据」。

## 推荐用法

1. `login_password_token`（手机号、密码）或 `set_token`
2. `search_apis`（如「预警」「客服」「导出」「结算」）
3. `get_api_detail`
4. `call_api`

## 目录结构

```
wecan-datum-mcp/
├── api-catalog.json   # 接口目录（可搜索）
├── package.json
├── README.md
└── src/
    └── server.js      # MCP 入口（stdio JSON-RPC）
```
