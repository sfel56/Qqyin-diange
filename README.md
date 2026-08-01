# QQ音乐点歌前端

基于 [迟言API - QQ音乐点歌](https://cyapi.top/api_details.php?id=31) 接口的纯静态前端。

## 功能

- 搜索 QQ 音乐曲库（歌名 / 歌手）
- 点击歌曲解析并在线试听
- 歌词同步滚动显示
- 响应式布局，适配移动端

## 部署到 Cloudflare Pages

本项目为纯静态站点，无需构建，支持两种方式：

### 方式一：Wrangler CLI

```bash
npm i -g wrangler
wrangler pages deploy . --project-name=qq-music
```

### 方式二：Dashboard 控制台

1. 进入 [Cloudflare Dashboard](https://dash.cloudflare.com) → Workers & Pages
2. 点击「创建应用程序」→「Pages」→「上传资源」
3. 将本目录（`index.html`、`style.css`、`app.js`）拖拽上传
4. 部署完成后即可通过 `https://<project>.pages.dev` 访问

## 接口说明

- 接口地址：`https://cyapi.top/API/qq_music.php`
- 请求方式：GET
- 返回格式：JSON（需传 `type=json`）

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| apikey | string | 是 | API Key |
| msg | string | 是 | 歌名 |
| n | integer | 否 | 选择的序号，不填返回歌曲列表 |
| num | integer | 否 | 返回数量，最大 50，默认 20 |
| type | string | 否 | 默认 text，支持 json |
| mid | string | 否 | 传入 mid 直接解析对应歌曲 |

> 说明：接口返回的播放地址为 `http://` 协议，前端已自动替换为 `https://`，避免部署后因混合内容被浏览器拦截。

## 目录结构

```
├── index.html   # 页面结构
├── style.css    # 样式
└── app.js       # 搜索 / 解析 / 播放 / 歌词逻辑
```
